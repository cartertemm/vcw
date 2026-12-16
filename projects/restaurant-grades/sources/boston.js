import { csvObjects } from "../fetch/csv.js";

export const cities = [{ slug: "boston", name: "Boston", state: "MA", hasNotes: true }];

const CSV_URL = "https://data.boston.gov/dataset/03693648-2c62-4a2c-a4ec-48de2ee14e18/resource/4582bec6-2b4f-4f9e-bc55-cbaa73117f4c/download/tmplu5yhoqi.csv";
const CHUNK_CHARS = 20_000_000;

export function* csvChunks(text, size = CHUNK_CHARS) {
	const headerEnd = text.indexOf("\n") + 1;
	const header = text.slice(0, headerEnd).replace(/^\uFEFF/, "");
	let start = headerEnd;
	while (start < text.length) {
		let end = Math.min(start + size, text.length);
		while (end < text.length) {
			const newline = text.indexOf("\n", end);
			end = newline === -1 ? text.length : newline + 1;
			if ((text.slice(start, end).split('"').length - 1) % 2 === 0) break;
		}
		yield header + text.slice(start, end);
		start = end;
	}
}

const RESTAURANT_CATEGORIES = new Set(["FS", "FT"]);

export function parseBoston(rows) {
	const inspections = new Map();
	for (const row of rows) {
		if (!RESTAURANT_CATEGORIES.has(row.licensecat)) continue;
		const id = `${row.licenseno}-${row.resultdttm}`;
		if (!inspections.has(id)) {
			inspections.set(id, {
				id,
				restaurant: row.businessname,
				address: row.address,
				date: row.resultdttm,
				score: null,
				result: row.result,
				violations: [],
				comments: []
			});
		}
		const inspection = inspections.get(id);
		if (row.violdesc) inspection.violations.push({ text: row.violdesc, severity: row.viol_level });
		if (row.comments) inspection.comments.push(row.comments);
	}
	return [...inspections.values()].map(({ comments, ...fields }) => ({ ...fields, notes: comments.join(" ") }));
}

export async function fetchCity(slug, { since, http, write, log }) {
	const text = (await http.request(CSV_URL)).text();
	const rows = [];
	for (const chunk of csvChunks(text)) {
		for (const row of csvObjects(chunk)) {
			if (row.resultdttm >= since) rows.push(row);
		}
	}
	log(`read ${text.length} characters, kept ${rows.length} rows`);
	for (const fields of parseBoston(rows)) write(fields);
}
