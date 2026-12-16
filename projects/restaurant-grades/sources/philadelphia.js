import { cleanText, toIsoDate } from "../fetch/record.js";

export const cities = [{ slug: "philadelphia", name: "Philadelphia", state: "PA", hasNotes: true }];

const BASE = "https://philadelphia-pa.healthinspections.us/philadelphia/";
const PAGE_SIZE = 20;
const ZIP_PREFIX = "191";
const REPORT_BLOCK = '<div style="border:1px solid #003399;width:95%;margin-bottom:10px;">';
const NOTE_BLOCK = /<div style="background-color:#EFEFEF;padding:5px;">([\s\S]*?)<\/div>/g;
const CODE_AND_NOTE = /^(\d+)\s*-?\s*([\s\S]*)$/;

function decode(text) {
	return cleanText(text.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
}

function usDate(date) {
	const [year, month, day] = date.split("-");
	return `${month}/${day}/${year}`;
}

export function parseZips(html) {
	const select = html.match(/<select name="zc"[\s\S]*?<\/select>/)?.[0] ?? "";
	return [...select.matchAll(/<option value="(\d{5})"/g)].map(match => match[1]).filter(zip => zip.startsWith(ZIP_PREFIX));
}

export function parseSearchPage(html) {
	const total = Number(html.match(/<b>(\d+) Facilit/)?.[1] ?? 0);
	const facilities = [...html.matchAll(/<a href="estab\.cfm\?facilityID=([^"&]+)"><b>([\s\S]*?)<\/b><\/a>[\s\S]*?<div style="margin-bottom:10px;">([\s\S]*?)<br \/>([\s\S]*?)<div/g)].map(match => ({
		facilityId: match[1],
		restaurant: decode(match[2]),
		address: [decode(match[3]), decode(match[4])].filter(Boolean).join(", ")
	}));
	return { total, facilities };
}

function parseBlock(block) {
	const violations = [];
	const notes = [];
	for (const match of block.matchAll(NOTE_BLOCK)) {
		const parts = cleanText(match[1]).match(CODE_AND_NOTE);
		if (!parts) continue;
		violations.push({ text: `Code ${parts[1]}`, severity: null });
		notes.push(parts[2]);
	}
	return { violations, notes: notes.join(" "), result: null };
}

export function parseFacilityName(html) {
	return decode(html.match(/<div id="demographic"[\s\S]*?<b[^>]*>([\s\S]*?)<\/b>/)?.[1] ?? "");
}

export function parseFacilityPage(html) {
	const inspections = [];
	for (const block of html.split(REPORT_BLOCK).slice(1)) {
		const inspectionId = block.match(/inspectionID=([0-9A-Fa-f-]+)/)?.[1];
		const date = toIsoDate(block.match(/Inspection Date:<\/b>\s*([\d/]+)/)?.[1]);
		if (!inspectionId || !date) continue;
		inspections.push({ inspectionId, date, restaurant: decode(block.match(/<b>([\s\S]*?)<\/b><\/div>/)?.[1] ?? ""), ...parseBlock(block) });
	}
	return inspections;
}

async function getText(http, path) {
	const response = await http.request(BASE + path);
	return response.ok ? response.text() : null;
}

export async function fetchCity(slug, { since, http, write, has, log }) {
	const today = usDate(new Date().toISOString().slice(0, 10));
	const home = await getText(http, "");
	const zips = parseZips(home ?? "");
	log(`${zips.length} zips`);
	const seen = new Set();
	let inspections = 0;
	for (const zip of zips) {
		for (let start = 1, total = Infinity; start <= total; start += PAGE_SIZE) {
			const query = `search.cfm?1=1&sd=${usDate(since)}&ed=${today}&kw1=&kw2=&rel1=F.organization_facility&rel2=F.organization_facility&zc=${zip}&facType=Any&dtRng=YES&pre=Contains&subType=Any&start=${start}`;
			const html = await getText(http, query);
			if (!html) {
				log(`search page failed for zip ${zip} start ${start}, skipping rest of zip`);
				break;
			}
			const page = parseSearchPage(html);
			total = page.total;
			for (const facility of page.facilities) {
				if (seen.has(facility.facilityId)) continue;
				seen.add(facility.facilityId);
				const facilityHtml = await getText(http, `estab.cfm?facilityID=${facility.facilityId}`);
				if (!facilityHtml) continue;
				const ownName = parseFacilityName(facilityHtml).toLowerCase();
				for (const inspection of parseFacilityPage(facilityHtml)) {
					if (ownName && inspection.restaurant.toLowerCase() !== ownName) {
						log(`skipped inspection ${inspection.inspectionId} of "${inspection.restaurant}" on page of "${ownName}"`);
						continue;
					}
					if (inspection.date < since || has(inspection.inspectionId)) continue;
					write({ id: inspection.inspectionId, restaurant: facility.restaurant, address: facility.address, date: inspection.date, score: null, result: inspection.result, violations: inspection.violations, notes: inspection.notes });
					inspections++;
				}
			}
		}
		log(`zip ${zip} done, ${seen.size} facilities, ${inspections} inspections`);
	}
}
