import { socrataRows } from "../fetch/socrata.js";

export const cities = [{ slug: "new-york", name: "New York", state: "NY", hasNotes: false }];

const PAGE_SIZE = 50000;
const PLACEHOLDER_YEAR = "1900";

function inspectionId(row) {
	return `${row.camis}-${row.inspection_date.slice(0, 10)}-${row.inspection_type}`;
}

export function parseNewYork(rows) {
	const inspections = new Map();
	for (const row of rows) {
		if (!row.inspection_date || row.inspection_date.startsWith(PLACEHOLDER_YEAR)) continue;
		const id = inspectionId(row);
		if (!inspections.has(id)) {
			inspections.set(id, {
				id,
				restaurant: row.dba,
				address: [[row.building, row.street].filter(Boolean).join(" "), row.boro].filter(Boolean).join(", "),
				date: row.inspection_date,
				score: row.score ?? null,
				result: row.grade ?? null,
				violations: [],
				notes: ""
			});
		}
		if (row.violation_code) {
			inspections.get(id).violations.push({
				text: `${row.violation_code}: ${row.violation_description}`,
				severity: row.critical_flag === "Critical" ? "critical" : null
			});
		}
	}
	return [...inspections.values()];
}

export async function fetchCity(slug, { since, http, write, log }) {
	const rows = [];
	for await (const row of socrataRows(http, {
		host: "data.cityofnewyork.us",
		dataset: "43nn-pn8j",
		where: `inspection_date >= '${since}T00:00:00'`,
		order: "camis,inspection_date",
		pageSize: PAGE_SIZE
	})) rows.push(row);
	const inspections = parseNewYork(rows);
	for (const fields of inspections) write(fields);
	log(`read ${rows.length} rows, ${inspections.length} inspections`);
}
