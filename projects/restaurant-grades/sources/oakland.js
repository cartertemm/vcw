import { arcgisRows } from "../fetch/arcgis.js";

export const cities = [{ slug: "oakland", name: "Oakland", state: "CA", hasNotes: false }];

const LAYER_URL = "https://services5.arcgis.com/ROBnTHSNjoZ2Wm1P/arcgis/rest/services/Restaurant_Inspections/FeatureServer/0";
const PAGE_SIZE = 2000;
const GRADE_NAMES = { G: "Green", Y: "Yellow", R: "Red" };

export function parseOakland(rows) {
	const inspections = new Map();
	for (const row of rows) {
		const id = `${row.Facility_ID}-${row.Activity_Date}`;
		if (!inspections.has(id)) {
			inspections.set(id, {
				id,
				restaurant: row.Facility_Name,
				address: [row.Address, row.City].filter(Boolean).join(", "),
				date: row.Activity_Date,
				score: null,
				result: GRADE_NAMES[row.Grade] ?? row.Grade ?? null,
				violations: [],
				notes: ""
			});
		}
		if (row.Violation_Description) inspections.get(id).violations.push({ text: row.Violation_Description, severity: null });
	}
	return [...inspections.values()];
}

export async function fetchCity(slug, { since, http, write, log }) {
	const rows = [];
	for await (const row of arcgisRows(http, {
		layerUrl: LAYER_URL,
		where: `City = 'OAKLAND' AND Activity_Date >= DATE '${since}'`,
		pageSize: PAGE_SIZE,
		extra: { orderByFields: "OBJECTID" }
	})) rows.push(row);
	const inspections = parseOakland(rows);
	for (const fields of inspections) write(fields);
	log(`read ${rows.length} rows, ${inspections.length} inspections`);
}
