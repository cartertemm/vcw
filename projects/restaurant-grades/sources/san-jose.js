import { socrataRows } from "../fetch/socrata.js";

export const cities = [{ slug: "san-jose", name: "San Jose", state: "CA", hasNotes: true }];

const HOST = "data.sccgov.org";
const CITY_NAME = "SAN JOSE";

function groupBy(rows, key) {
	const groups = new Map();
	for (const row of rows) {
		if (!groups.has(row[key])) groups.set(row[key], []);
		groups.get(row[key]).push(row);
	}
	return groups;
}

export function parseSanJose({ businesses, inspections, violations }) {
	const inHere = new Map(businesses.filter(business => business.city?.toUpperCase() === CITY_NAME).map(business => [business.business_id, business]));
	const violationsById = groupBy(violations, "inspection_id");
	const records = [];
	for (const inspection of inspections) {
		const business = inHere.get(inspection.business_id);
		if (!business) continue;
		const id = inspection.inspection_id ?? inspection.inpsection_id;
		const rows = violationsById.get(id) ?? [];
		records.push({
			id,
			restaurant: business.name,
			address: business.address,
			date: inspection.date,
			score: inspection.score ?? null,
			result: inspection.result,
			violations: rows.map(row => ({ text: row.description, severity: row.critical ? "critical" : null })),
			notes: [inspection.inspection_comment, ...rows.map(row => row.violation_comment)].filter(Boolean).join(" ")
		});
	}
	return records;
}

async function collect(http, dataset, where, order) {
	const rows = [];
	for await (const row of socrataRows(http, { host: HOST, dataset, where, order })) rows.push(row);
	return rows;
}

export async function fetchCity(slug, { since, http, write, log }) {
	const businesses = await collect(http, "vuw7-jmjk", "1=1", "business_id");
	const violations = await collect(http, "wkaa-4ccv", "1=1", "inspection_id");
	const inspections = await collect(http, "2u2d-8jej", `date >= '${since.replaceAll("-", "")}'`, "inpsection_id");
	log(`read ${businesses.length} businesses, ${inspections.length} inspections, ${violations.length} violations`);
	for (const fields of parseSanJose({ businesses, inspections, violations })) write(fields);
}
