import { socrataRows } from "../fetch/socrata.js";

export const cities = [{ slug: "san-francisco", name: "San Francisco", state: "CA", hasNotes: false }];

const CODE_BOUNDARY = /,\s+(?=\d{6}(?:\.\d+)?\b)/;

function parseSanFranciscoRow(row) {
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

export function parseSanFrancisco(rows) {
	const inspections = new Map();
	for (const row of rows) {
		const fields = parseSanFranciscoRow(row);
		const existing = inspections.get(fields.id);
		if (existing) existing.violations.push(...fields.violations);
		else inspections.set(fields.id, fields);
	}
	return [...inspections.values()];
}

export async function fetchCity(slug, { since, http, write, log }) {
	const today = new Date().toISOString().slice(0, 10);
	const rows = [];
	for await (const row of socrataRows(http, {
		host: "data.sfgov.org",
		dataset: "tvy3-wexg",
		where: `inspection_date >= '${since}T00:00:00' AND inspection_date <= '${today}T23:59:59'`,
		order: ":id"
	})) rows.push(row);
	const inspections = parseSanFrancisco(rows);
	for (const fields of inspections) write(fields);
	log(`read ${rows.length} rows, ${inspections.length} inspections`);
}
