import { cleanText, toIsoDate } from "../fetch/record.js";
import { pdfToText } from "../fetch/tools.js";

export const cities = [{ slug: "baltimore", name: "Baltimore", state: "MD", hasNotes: true }];

const API = "https://baltimoreportal.jadian.com/api/public-portal";
const PAGE_SIZE = 100;
const DISTRICT_COUNT = 14;
const JSON_HEADERS = { "Content-Type": "application/json", Accept: "application/json" };
const PDF_MAGIC = "%PDF";
const LOG_EVERY = 100;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const OBSERVATIONS_HEADER = "OBSERVATIONS AND CORRECTIVE ACTIONS";
const SKIPPED_BLOCKS = [
	{ start: /Person-in-charge\s+Inspector \(Print\)/, end: /Establishment Copy/ },
	{ start: /Any person aggrieved/, end: /\[Health Code/ }
];
const SKIPPED_LINE = /^\s*Number\s+Violations\s*$|Violations cited in this report must be corrected/;
const GUTTER = /^\s*(?:\d{1,2}[a-z]?(?=\s{2,}|$))?\s*(?:[^\x00-\x7F](?=\s|$))?/;
const CORRECTED_ON_SITE = /Corrected\s+On\s+Site:\s*\[[^\]]*\]/;
const CITATION = /\[\d/;

export function parseSearch(json) {
	return {
		total: json.totalCount,
		facilities: json.facilities.map(facility => ({
			facilityId: facility.facilityId,
			restaurant: cleanText(facility.name),
			address: cleanText(facility.streetAddress) || null,
			latest: toIsoDate(facility.latestInspectionDate),
			reportCount: facility.reportCount
		}))
	};
}

export function parseReports(json) {
	return json.map(report => ({ id: report.auditId, date: toIsoDate(report.inspectionDate), hasFile: report.hasFile }));
}

function observationText(text) {
	const start = text.indexOf(OBSERVATIONS_HEADER);
	if (start < 0) return "";
	const kept = [];
	let skipUntil = null;
	for (const line of text.slice(start).split(/\r?\n/).slice(1)) {
		const clean = line.replace(/\f/g, "");
		if (skipUntil) {
			if (skipUntil.test(clean)) skipUntil = null;
			continue;
		}
		const block = SKIPPED_BLOCKS.find(candidate => candidate.start.test(clean));
		if (block) {
			skipUntil = block.end;
			continue;
		}
		if (!SKIPPED_LINE.test(clean)) kept.push(clean.replace(GUTTER, ""));
	}
	return cleanText(kept.join(" "));
}

function capitalRuns(text) {
	const runs = [];
	let run = [];
	const finish = () => {
		while (run.length && !/[A-Z]{2}/.test(run[0])) run.shift();
		if (run.filter(word => /[A-Z]{2}/.test(word)).length >= 2) runs.push(run.join(" "));
		run = [];
	};
	for (const word of text.replace(/([a-z])([A-Z]{2,})/g, "$1 $2").replace(/[[\]]/g, " ").split(/\s+/)) {
		if (/[a-z]/.test(word)) finish();
		else if (word) run.push(word);
	}
	finish();
	return runs;
}

export function parseBaltimoreReport(text) {
	const section = observationText(text).replace(EMAIL, "");
	const violations = section.split(CORRECTED_ON_SITE).slice(0, -1).filter(part => CITATION.test(part)).map(part => ({ text: cleanText(part.split("[")[0]), severity: null }));
	return { violations, notes: capitalRuns(section).join(" ").replace(/\s+([.,])/g, "$1") };
}

async function getOk(http, url, options) {
	const response = await http.request(url, { cache: false, ...options });
	if (!response.ok) throw new Error(`${response.status} from ${url}`);
	return response;
}

async function* searchDistrict(http, district) {
	for (let page = 1; ; page++) {
		const body = JSON.stringify({ filters: { CityCouncilDistrict: district }, page, pageSize: PAGE_SIZE });
		const { total, facilities } = parseSearch((await getOk(http, `${API}/search`, { method: "POST", headers: JSON_HEADERS, body })).json());
		yield* facilities;
		if (!facilities.length || facilities.at(-1).reportCount === 0 || page * PAGE_SIZE >= total) return;
	}
}

async function* searchFacilities(http) {
	for (let number = 1; number <= DISTRICT_COUNT; number++) yield* searchDistrict(http, String(number).padStart(2, "0"));
}

export async function fetchCity(slug, { since, http, write, has, log }) {
	const seen = new Set();
	let facilityCount = 0;
	let inspectionCount = 0;
	for await (const facility of searchFacilities(http)) {
		if (seen.has(facility.facilityId)) continue;
		seen.add(facility.facilityId);
		if (!facility.reportCount || !facility.latest || facility.latest < since) continue;
		facilityCount++;
		const reports = parseReports((await getOk(http, `${API}/facilities/${encodeURIComponent(facility.facilityId)}/reports`)).json());
		for (const report of reports) {
			if (!report.date || report.date < since || has(report.id)) continue;
			if (!report.hasFile) {
				log(`no file for report ${report.id}`);
				continue;
			}
			const pdf = (await getOk(http, `${API}/reports/${encodeURIComponent(report.id)}/download`)).body;
			if (pdf.subarray(0, PDF_MAGIC.length).toString() !== PDF_MAGIC) {
				log(`report ${report.id} is not a PDF`);
				continue;
			}
			write({ id: report.id, restaurant: facility.restaurant, address: facility.address, date: report.date, score: null, result: null, ...parseBaltimoreReport(await pdfToText(pdf)) });
			inspectionCount++;
		}
		if (facilityCount % LOG_EVERY === 0) log(`${facilityCount} facilities, ${inspectionCount} inspections`);
	}
	log(`read ${facilityCount} facilities, ${inspectionCount} inspections`);
}
