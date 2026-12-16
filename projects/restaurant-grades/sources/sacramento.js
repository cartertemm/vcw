import { arcgisRows } from "../fetch/arcgis.js";
import { sentenceCase, toIsoDate } from "../fetch/record.js";

export const cities = [{ slug: "sacramento", name: "Sacramento", state: "CA", hasNotes: false }];

const LAYER_URL = "https://services1.arcgis.com/5NARefyPVtAeuJPU/arcgis/rest/services/Food_Inspections/FeatureServer/1";
const PAGE_SIZE = 2000;
const CITY_PATTERN = /,\s*Sacramento\s+\d/i;
const COMMA_PHRASES = ["FOOD IN GOOD CONDITION, SAFE, AND UNADULTERATED", "RESTROOMS MAINTAINED, SUPPLIED, AND ACCESSIBLE"];
const COMMA_MARK = "\u0000";

function splitViolations(text) {
	let masked = text;
	for (const phrase of COMMA_PHRASES) masked = masked.replaceAll(phrase, phrase.replaceAll(",", COMMA_MARK));
	return masked.split(/,\s*/).map(part => part.replaceAll(COMMA_MARK, ",").trim()).filter(Boolean);
}

export function parseSacramento(rows) {
	const inspections = new Map();
	for (const row of rows) {
		if (!CITY_PATTERN.test(row.Facility_Address ?? "")) continue;
		const date = toIsoDate(row.Inspection_Date);
		const id = [row.Facility_ID, date, row.Description?.trim(), row.Inspection_Type].join("-");
		if (!inspections.has(id)) {
			inspections.set(id, {
				id,
				restaurant: row.Facility_Name,
				address: row.Facility_Address,
				date,
				score: null,
				result: row.Inspection_Result ?? null,
				violations: [],
				notes: ""
			});
		}
		const violations = inspections.get(id).violations;
		for (const text of splitViolations(row.Violation_Description ?? "")) {
			const violation = { text: sentenceCase(text), severity: null };
			if (!violations.some(existing => existing.text === violation.text)) violations.push(violation);
		}
	}
	return [...inspections.values()];
}

export async function fetchCity(slug, { since, http, write, log }) {
	const rows = [];
	for await (const row of arcgisRows(http, {
		layerUrl: LAYER_URL,
		where: `Inspection_Date >= DATE '${since}'`,
		pageSize: PAGE_SIZE,
		extra: { orderByFields: "OBJECTID" }
	})) rows.push(row);
	const inspections = parseSacramento(rows);
	for (const fields of inspections) write(fields);
	log(`read ${rows.length} rows, ${inspections.length} inspections`);
}
