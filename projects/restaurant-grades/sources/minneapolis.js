import { arcgisRows } from "../fetch/arcgis.js";

export const cities = [{ slug: "minneapolis", name: "Minneapolis", state: "MN", hasNotes: true }];

const LAYER_URL = "https://services.arcgis.com/afSMGVsC7QlRK1kZ/ArcGIS/rest/services/Food_Inspections/FeatureServer/0";
const NO_VIOLATION_ID = -1;

export function parseMinneapolis(rows) {
	const inspections = new Map();
	for (const row of rows) {
		const id = String(row.InspectionIDNumber);
		if (!inspections.has(id)) {
			inspections.set(id, {
				id,
				restaurant: row.BusinessName,
				address: row.FullAddress,
				date: row.DateOfInspection,
				score: row.InspectionScore,
				result: row.InspectionResult,
				violations: [],
				comments: []
			});
		}
		if (row.ViolationIDNumber === NO_VIOLATION_ID) continue;
		const inspection = inspections.get(id);
		if (row.FoodCodeText) inspection.violations.push({ text: row.FoodCodeText, severity: row.ViolationPriority });
		if (row.InspectorComments) inspection.comments.push(row.InspectorComments);
	}
	return [...inspections.values()].map(({ comments, ...fields }) => ({ ...fields, notes: comments.join(" ") }));
}

export async function fetchCity(slug, { since, http, write, log }) {
	const rows = [];
	for await (const row of arcgisRows(http, {
		layerUrl: LAYER_URL,
		where: `DateOfInspection >= DATE '${since}' AND FacilityCategory = 'RESTAURANT'`,
		extra: { orderByFields: "InspectionIDNumber,ViolationIDNumber" }
	})) rows.push(row);
	log(`read ${rows.length} rows`);
	for (const fields of parseMinneapolis(rows)) write(fields);
}
