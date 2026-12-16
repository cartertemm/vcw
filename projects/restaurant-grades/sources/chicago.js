import { socrataRows } from "../fetch/socrata.js";

export const cities = [{ slug: "chicago", name: "Chicago", state: "IL", hasNotes: true }];

const VIOLATION_SEPARATOR = " | ";
const COMMENT_MARKER = " - Comments: ";

export function parseChicagoRow(row) {
	const violations = [];
	const notes = [];
	for (const part of (row.violations ?? "").split(VIOLATION_SEPARATOR)) {
		if (!part.trim()) continue;
		const [text, ...comment] = part.split(COMMENT_MARKER);
		violations.push({ text, severity: null });
		if (comment.length) notes.push(comment.join(COMMENT_MARKER));
	}
	return {
		id: row.inspection_id,
		restaurant: row.dba_name,
		address: row.address,
		date: row.inspection_date,
		score: null,
		result: row.results,
		violations,
		notes: notes.join(" ")
	};
}

export async function fetchCity(slug, { since, http, write, log }) {
	let count = 0;
	const rows = socrataRows(http, {
		host: "data.cityofchicago.org",
		dataset: "4ijn-s7e5",
		where: `inspection_date >= '${since}T00:00:00'`,
		order: "inspection_id"
	});
	for await (const row of rows) {
		write(parseChicagoRow(row));
		count++;
	}
	log(`read ${count} rows`);
}
