import { socrataRows } from "../fetch/socrata.js";

export const cities = [{ slug: "san-francisco", name: "San Francisco", state: "CA", hasNotes: false }];

const CODE_BOUNDARY = /,\s+(?=\d{6}(?:\.\d+)?\b)/;

export function parseSanFrancisco(row) {
	return {
		id: `${row.permit_number}-${row.inspection_date.slice(0, 10)}`,
		restaurant: row.dba,
		address: row.street_address,
		date: row.inspection_date,
		score: null,
		result: row.facility_rating_status ?? null,
		violations: (row.violation_codes ?? "").split(CODE_BOUNDARY).filter(Boolean).map(text => ({ text, severity: null })),
		notes: ""
	};
}

export async function fetchCity(slug, { since, http, write, log }) {
	const today = new Date().toISOString().slice(0, 10);
	let count = 0;
	const rows = socrataRows(http, {
		host: "data.sfgov.org",
		dataset: "tvy3-wexg",
		where: `inspection_date >= '${since}T00:00:00' AND inspection_date <= '${today}T23:59:59'`,
		order: ":id"
	});
	for await (const row of rows) {
		write(parseSanFrancisco(row));
		count++;
	}
	log(`read ${count} rows`);
}
