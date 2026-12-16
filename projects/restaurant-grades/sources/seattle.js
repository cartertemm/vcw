import { socrataRows } from "../fetch/socrata.js";

export const cities = [{ slug: "seattle", name: "Seattle", state: "WA", hasNotes: false }];

export function parseSeattle(rows) {
	const inspections = new Map();
	for (const row of rows) {
		const id = row.inspection_serial_num;
		if (!inspections.has(id)) {
			inspections.set(id, {
				id,
				restaurant: row.name,
				address: row.address,
				date: row.inspection_date,
				score: row.inspection_score ?? null,
				result: row.inspection_result ?? null,
				violations: [],
				notes: ""
			});
		}
		if (row.violation_description) inspections.get(id).violations.push({ text: row.violation_description, severity: row.violation_type ?? null });
	}
	return [...inspections.values()];
}

export async function fetchCity(slug, { since, http, write, log }) {
	const rows = [];
	for await (const row of socrataRows(http, {
		host: "data.kingcounty.gov",
		dataset: "r878-4sxa",
		where: `inspection_date >= '${since}T00:00:00' AND upper(city) = 'SEATTLE'`,
		order: ":id"
	})) rows.push(row);
	const inspections = parseSeattle(rows);
	for (const fields of inspections) write(fields);
	log(`read ${rows.length} rows, ${inspections.length} inspections`);
}
