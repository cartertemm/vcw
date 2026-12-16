import { csvObjects } from "../fetch/csv.js";

export const cities = [{ slug: "los-angeles", name: "Los Angeles", state: "CA", hasNotes: false }];

const INSPECTIONS_URL = "https://www.arcgis.com/sharing/rest/content/items/19b6607ac82c4512b10811870975dbdc/data";
const VIOLATIONS_URL = "https://www.arcgis.com/sharing/rest/content/items/5eaea9f89b7549ee841da7617d3a9cba/data";
const CITY = "LOS ANGELES";
const OUT_OF_COMPLIANCE = "OUT OF COMPLIANCE";

export function parseLosAngeles({ inspections, violations }) {
	const violationsBySerial = new Map();
	for (const row of csvObjects(violations)) {
		if (row["VIOLATION STATUS"] !== OUT_OF_COMPLIANCE) continue;
		const serial = row["SERIAL NUMBER"];
		if (!violationsBySerial.has(serial)) violationsBySerial.set(serial, []);
		violationsBySerial.get(serial).push({ text: row["VIOLATION DESCRIPTION"], severity: null });
	}
	return csvObjects(inspections)
		.filter(row => row["FACILITY CITY"] === CITY)
		.map(row => ({
			id: row["SERIAL NUMBER"],
			restaurant: row["FACILITY NAME"],
			address: row["FACILITY ADDRESS"],
			date: row["ACTIVITY DATE"].trim(),
			score: row.SCORE,
			result: row.GRADE,
			violations: violationsBySerial.get(row["SERIAL NUMBER"]) ?? [],
			notes: ""
		}));
}

export async function fetchCity(slug, { http, write, log }) {
	const inspections = (await http.request(INSPECTIONS_URL)).text();
	const violations = (await http.request(VIOLATIONS_URL)).text();
	const records = parseLosAngeles({ inspections, violations });
	for (const fields of records) write(fields);
	log(`read ${records.length} inspections`);
}
