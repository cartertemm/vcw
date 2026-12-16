import { cleanText, sentenceCase } from "../fetch/record.js";

export const cities = [{ slug: "milwaukee", name: "Milwaukee", state: "WI", hasNotes: true }];

const BASE = "https://healthinspection.healthspace.com/clients/wi/Milwaukee/Web.nsf/";
const DATABASE = "Agate/HealthSpace%21%21Clients/WI/Milwaukee/Milwaukee_EHS_Live.nsf";
const SEARCH_CAP = 240;
const ALPHABET = "abcdefghijklmnopqrstuvwxyz";
const CHARACTERS = `${ALPHABET}0123456789`;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decode(html) {
	const text = html
		.replace(/<[^>]*>/g, "")
		.replace(/&#(\d+);/g, (match, code) => String.fromCodePoint(Number(code)))
		.replace(/&([a-z]+);/gi, (match, name) => ENTITIES[name.toLowerCase()] ?? match);
	return cleanText(text);
}

function toIsoDate(text) {
	const match = text.match(/(\d{1,2})-([A-Za-z]{3})-(\d{4})/);
	const month = match ? MONTHS.indexOf(match[2].toLowerCase()) : -1;
	if (month < 0) return null;
	return `${match[3]}-${String(month + 1).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
}

export function parseSearch(json) {
	return json.map(row => ({
		unid: row.unid,
		name: cleanText(row.name),
		address: cleanText(row.Address),
		postalCode: cleanText(row.PostalCode),
		facilityId: cleanText(row.FacilityID),
		subType: cleanText(row.SubType)
	}));
}

export function parseFacilityPage(html) {
	const dates = new Map();
	for (const match of html.matchAll(/repeatInspections:(\d+):inspectionSummaryCF1">([^<]*)</g)) {
		dates.set(match[1], toIsoDate(decode(match[2])));
	}
	const inspections = [];
	for (const match of html.matchAll(/repeatInspections_(\d+)__id\d+_clientSide_onclick[\s\S]*?var inspunid = "([0-9A-Fa-f]+)"/g)) {
		const date = dates.get(match[1]);
		if (date) inspections.push({ inspectionId: match[2], date });
	}
	return inspections;
}

function parseViolationBlock(block) {
	const description = block.match(/violationDescriptionCF1"[^>]*>([\s\S]*?)<\/span>/);
	const severity = block.match(/btn btn-xs btn-\w+">([\s\S]*?)<\/a>/);
	const observations = [...block.matchAll(/>Observation(?:&nbsp;|\s)*(?:\([^)]*\))?:<\/span>(?:&nbsp;|\s)*<span[^>]*>([\s\S]*?)<\/span>/g)];
	return {
		text: description ? sentenceCase(decode(description[1])) : "",
		severity: severity ? decode(severity[1]).toLowerCase() : null,
		observation: observations.map(match => decode(match[1])).filter(Boolean).join(" ")
	};
}

export function parseInspectionPage(html) {
	const violations = [];
	const notes = [];
	for (const block of html.split('class="violation-panel').slice(1)) {
		const { text, severity, observation } = parseViolationBlock(block);
		if (text) violations.push({ text, severity });
		if (observation) notes.push(observation);
	}
	const reinspection = html.match(/fuiReqCF1">([^<]*)</);
	return {
		violations,
		notes: notes.join(" "),
		result: reinspection && decode(reinspection[1]).toLowerCase() === "yes" ? "Re-inspection required" : null
	};
}

function searchUrl(prefix) {
	return `${BASE}restQuery.xsp/searchFacilities?query=${encodeURIComponent(prefix)}&maxcount=1000&module=Food&viewname=XPagesFacilitiesByType&source=util_searchEstablishments.cc`;
}

function inspectionUrl(facilityId, inspectionId) {
	return `${BASE}formInspection.xsp?databaseName=${DATABASE}&documentId=${inspectionId}&id=${facilityId}&action=openDocument`;
}

async function* searchFacilities(http, log) {
	const queue = [...[...ALPHABET].flatMap(first => [...ALPHABET].map(second => first + second)), ...[..."0123456789"]];
	while (queue.length) {
		const prefix = queue.shift();
		const facilities = parseSearch((await http.request(searchUrl(prefix))).json());
		if (facilities.length >= SEARCH_CAP && prefix.length < 3) {
			queue.unshift(...[...CHARACTERS].map(character => prefix + character));
			continue;
		}
		if (facilities.length >= SEARCH_CAP) log(`prefix ${prefix} hit the cap of ${SEARCH_CAP}`);
		yield* facilities;
	}
}

export async function fetchCity(slug, { since, http, write, has, log }) {
	const seen = new Set();
	let facilityCount = 0;
	let inspectionCount = 0;
	for await (const facility of searchFacilities(http, log)) {
		if (seen.has(facility.unid)) continue;
		seen.add(facility.unid);
		facilityCount++;
		const page = await http.request(`${BASE}formFacility.xsp?id=${facility.unid}&module=Food`);
		for (const { inspectionId, date } of parseFacilityPage(page.text())) {
			if (date < since || has(inspectionId)) continue;
			const parsed = parseInspectionPage((await http.request(inspectionUrl(facility.unid, inspectionId))).text());
			write({
				id: inspectionId,
				restaurant: facility.name,
				address: facility.address,
				date,
				score: null,
				result: parsed.result,
				violations: parsed.violations,
				notes: parsed.notes
			});
			inspectionCount++;
		}
		if (facilityCount % 100 === 0) log(`${facilityCount} facilities, ${inspectionCount} inspections`);
	}
	log(`read ${facilityCount} facilities, ${inspectionCount} inspections`);
}
