import { listZip, unzipEntry } from "../fetch/tools.js";

export const cities = [{ slug: "las-vegas", name: "Las Vegas", state: "NV", hasNotes: false }];

const ZIP_URL = "https://www.southernnevadahealthdistrict.org/restaurants/download/restaurants.zip";
const CITY = "las vegas";
const FIELD_SEPARATOR = ";";

function splitRows(text) {
	return text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean).map(line => line.split(FIELD_SEPARATOR));
}

function tableObjects(text, log) {
	const [header, ...rows] = splitRows(text);
	const valid = rows.filter(row => row.length === header.length);
	if (valid.length < rows.length) log(`skipped ${rows.length - valid.length} rows with the wrong column count`);
	return valid.map(row => Object.fromEntries(header.map((key, index) => [key, row[index]])));
}

function violationDescriptions(text) {
	const descriptions = new Map();
	for (const [id, , , , ...rest] of splitRows(text).slice(1)) descriptions.set(id, rest.slice(0, -1).join(FIELD_SEPARATOR));
	return descriptions;
}

export function parseLasVegas({ establishments, inspections, violations }, log = () => {}) {
	const places = new Map(tableObjects(establishments, log).filter(row => row.city_name.toLowerCase() === CITY).map(row => [row.permit_number, row]));
	const descriptions = violationDescriptions(violations);
	let unknownViolations = 0;
	const records = tableObjects(inspections, log)
		.filter(row => places.has(row.permit_number))
		.map(row => ({
			id: row.serial_number,
			restaurant: places.get(row.permit_number).restaurant_name,
			address: places.get(row.permit_number).address,
			date: row.inspection_date,
			score: row.inspection_demerits,
			result: row.inspection_grade || row.inspection_result.replaceAll('"', ""),
			violations: row.violations.split(",").filter(Boolean).flatMap(id => {
				if (descriptions.has(id)) return [{ text: descriptions.get(id), severity: null }];
				unknownViolations++;
				return [];
			}),
			notes: ""
		}));
	if (unknownViolations) log(`skipped ${unknownViolations} violation ids with no description`);
	return records;
}

function entryNamed(entries, name) {
	const entry = entries.find(candidate => (candidate === name || candidate.endsWith(`/${name}`)) && !candidate.includes("backup"));
	if (!entry) throw new Error(`${name} is not in the zip`);
	return entry;
}

export async function fetchCity(slug, { http, write, log }) {
	const zip = (await http.request(ZIP_URL)).body;
	const entries = await listZip(zip);
	const read = async name => (await unzipEntry(zip, entryNamed(entries, name))).toString("utf8");
	const records = parseLasVegas({
		establishments: await read("restaurant_establishments.csv"),
		inspections: await read("restaurant_inspections.csv"),
		violations: await read("restaurant_violations.csv")
	}, log);
	for (const fields of records) write(fields);
	log(`read ${records.length} inspections`);
}
