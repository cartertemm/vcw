import { arcgisRows } from "../fetch/arcgis.js";

export const cities = [{ slug: "detroit", name: "Detroit", state: "MI", hasNotes: true }];

const SERVICE_URL = "https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/food_service_establishment_inspections/FeatureServer";
const ESTABLISHMENTS_LAYER = `${SERVICE_URL}/0`;
const VIOLATIONS_LAYER = `${SERVICE_URL}/2`;
const RESTAURANT_TYPE = "Food Service Establishment";

export function parseDetroit({ establishments, violations }) {
	const restaurants = new Map(establishments.filter(row => row.establishment_type === RESTAURANT_TYPE).map(row => [row.establishment_id, row]));
	const inspections = new Map();
	for (const row of violations) {
		const establishment = restaurants.get(row.establishment_id);
		if (!establishment) continue;
		const id = String(row.inspection_id);
		if (!inspections.has(id)) {
			inspections.set(id, {
				id,
				restaurant: establishment.establishment_name,
				address: establishment.address,
				date: row.inspection_date,
				score: null,
				result: null,
				violations: [],
				notes: []
			});
		}
		const inspection = inspections.get(id);
		inspection.violations.push({ text: row.violation_description, severity: row.violation_type });
		inspection.notes.push(row.problem_description, row.correction_description);
	}
	return [...inspections.values()].map(fields => ({ ...fields, notes: fields.notes.filter(Boolean).join(" ") }));
}

async function collect(http, layerUrl, where, orderBy) {
	const rows = [];
	for await (const row of arcgisRows(http, { layerUrl, where, extra: { orderByFields: orderBy } })) rows.push(row);
	return rows;
}

export async function fetchCity(slug, { since, http, write, log }) {
	const establishments = await collect(http, ESTABLISHMENTS_LAYER, "1=1", "establishment_id");
	const violations = await collect(http, VIOLATIONS_LAYER, `inspection_date >= DATE '${since}'`, "inspection_id,ObjectId");
	log(`read ${establishments.length} establishments, ${violations.length} violation rows`);
	for (const fields of parseDetroit({ establishments, violations })) write(fields);
}
