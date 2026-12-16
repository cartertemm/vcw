import { pdfToText } from "../fetch/tools.js";
import { toIsoDate, toUsDate } from "../fetch/record.js";

export const cities = [{ slug: "fresno", name: "Fresno", state: "CA", hasNotes: true }];

const BASE = "https://www.fresnohealthinspections.org";
const CITY_FILTER = "FRESNO";
const REPORT_TYPE = "Inspection Reports";
const FOOD_TITLE = /food|^$/i;
const DATA_MARKER = '"data":{"Data":';
const PDF_MAGIC = "%PDF";
const BODY_PREVIEW_CHARS = 120;
const PAGE_LINE = /^\s*Page \d+ of \d+\s*$|^\s*FA\d+ \/ FOOD\d+/;

export function parseToken(html) {
	const input = html.match(/<input[^>]*__RequestVerificationToken[^>]*>/)?.[0];
	return input?.match(/value="([^"]+)"/)?.[1] ?? null;
}

function embeddedRows(html) {
	const start = html.indexOf(DATA_MARKER);
	if (start < 0) return [];
	const from = start + DATA_MARKER.length;
	let depth = 0;
	let end = from;
	do {
		if (html[end] === "[") depth++;
		if (html[end] === "]") depth--;
		end++;
	} while (depth > 0 && end < html.length);
	return JSON.parse(html.slice(from, end));
}

export function parseSearchResults(html) {
	return embeddedRows(html)
		.filter(row => row.City === CITY_FILTER)
		.map(row => ({
			id: row.ID,
			name: row.Name,
			address: `${row.Address}, ${row.City}, ${row.State} ${row.ZipCode}`
		}));
}

export function parseDocuments(html) {
	return embeddedRows(html)
		.filter(doc => doc.Type === REPORT_TYPE && FOOD_TITLE.test(doc.DocumentTitle))
		.map(doc => ({ id: doc.ID, date: toIsoDate(doc.Date), url: doc.URL }));
}

function reportLines(text) {
	return text.replace(/\f/g, "").split(/\r?\n/).filter(line => !PAGE_LINE.test(line));
}

function sectionBetween(lines, startPattern, endPattern) {
	const start = lines.findIndex(line => startPattern.test(line));
	if (start < 0) return [];
	const rest = lines.slice(start + 1);
	const end = rest.findIndex(line => endPattern.test(line));
	return end < 0 ? rest : rest.slice(0, end);
}

function commentText(lines) {
	return lines
		.map(line => line.trim())
		.filter(line => line && line !== ".")
		.join(" ")
		.replace(/^\.\s*/, "");
}

export function parseFresnoReport(text) {
	const lines = reportLines(text);
	const violationLines = sectionBetween(lines, /^Violations \/ Not in compliance/, /^TEMPERATURE CONTROL|^Observed and in Compliance/);
	const violations = [];
	const notes = [];
	let current = null;
	let field = null;
	for (const line of violationLines) {
		const item = line.match(/^\d+[a-z]?\.\s+(.+)$/);
		if (item) {
			current = { text: item[1].trim(), comment: [] };
			violations.push(current);
			field = null;
			continue;
		}
		if (!current) continue;
		const marker = line.match(/^\s+(Violation|Comments|Remedy):(.*)$/);
		if (marker) {
			field = marker[1];
			if (field === "Comments") current.comment.push(marker[2]);
			continue;
		}
		if (field === "Comments") current.comment.push(line);
	}
	for (const violation of violations) notes.push(commentText(violation.comment));
	const general = sectionBetween(lines, /^General Comments:/, /^\s*NOTICE:|^Received By:/);
	notes.push(commentText(general));
	return {
		violations: violations.map(violation => ({ text: violation.text, severity: null })),
		notes: notes.filter(Boolean).join(" "),
		result: null
	};
}

function cookieHeader(response) {
	return response.headers.getSetCookie().map(cookie => cookie.split(";")[0]).join("; ");
}

export async function fetchCity(slug, { since, http, write, has, log }) {
	const home = await http.request(`${BASE}/`, { cache: false });
	const cookie = cookieHeader(home);
	const form = new URLSearchParams({
		__RequestVerificationToken: parseToken(home.text()),
		searchName: "",
		searchAddress: "",
		searchCity: "",
		searchZip: "",
		searchDocType: REPORT_TYPE,
		searchStartDate: toUsDate(since),
		searchAPN: ""
	});
	const search = await http.request(`${BASE}/search-results/inspection`, {
		method: "POST",
		cache: false,
		headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
		body: form.toString()
	});
	const facilities = parseSearchResults(search.text());
	log(`found ${facilities.length} facilities`);
	let count = 0;
	for (const facility of facilities) {
		const page = await http.request(`${BASE}/search-results/inspection/facility?id=${encodeURIComponent(facility.id)}`, { cache: false, headers: { cookie } });
		for (const doc of parseDocuments(page.text())) {
			if (doc.date < since || has(doc.id)) continue;
			const pdf = await http.request(`${BASE}${doc.url}`, { cache: false, headers: { cookie } });
			if (!pdf.body.subarray(0, PDF_MAGIC.length).equals(Buffer.from(PDF_MAGIC))) {
				log(`skipped ${doc.id}: not a PDF (status ${pdf.status}, content-type ${pdf.headers.get("content-type")}): ${pdf.text().slice(0, BODY_PREVIEW_CHARS)}`);
				continue;
			}
			const report = parseFresnoReport(await pdfToText(pdf.body));
			write({ id: doc.id, restaurant: facility.name, address: facility.address, date: doc.date, score: null, ...report });
			count++;
		}
	}
	log(`wrote ${count} reports`);
}
