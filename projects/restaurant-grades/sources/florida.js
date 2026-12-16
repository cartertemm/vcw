import { xlsxRows } from "../fetch/tools.js";
import { csvObjects } from "../fetch/csv.js";
import { VIOLATION_TEXT } from "./florida-codes.js";

export const cities = [
	{ slug: "miami", name: "Miami", state: "FL", hasNotes: false, county: "Dade", district: 1 },
	{ slug: "tampa", name: "Tampa", state: "FL", hasNotes: false, county: "Hillsborough", district: 3 },
	{ slug: "jacksonville", name: "Jacksonville", state: "FL", hasNotes: false, county: "Duval", district: 5 }
];

const BASE_URL = "https://www2.myfloridalicense.com";
const FISCAL_YEAR_START_MONTH = 7;
const VIOLATION_COUNT = 58;
const PRIOR_YEAR_HEADERS = {
	CNTY_DESC: "County Name",
	DBA_NAME: "Business (DBA-Does Business As) Name",
	LOC_ADDRESS: "Location Address",
	LOC_CITY: "Location City",
	INSP_NO: "Inspection Number",
	VISIT_NO: "Visit Number",
	DISPOSITION: "Inspection Disposition",
	INSP_DATE: "Inspection Date"
};

function currentHeader(name) {
	const violation = name.match(/^V_(\d{2})$/);
	return violation ? `Violation ${violation[1]}` : PRIOR_YEAR_HEADERS[name] ?? name;
}

export function* xlsxObjects(rows) {
	const header = rows[0].cells.map(value => currentHeader(value.trim()));
	for (const row of rows.slice(1)) yield Object.fromEntries(header.map((key, index) => [key, row.cells[index]]));
}

function inCity(row, city) {
	return row["Location City"].trim().toUpperCase() === city.name.toUpperCase() && row["County Name"].trim() === city.county;
}

export function parseFloridaRow(row, cityName) {
	const city = cities.find(entry => entry.name === cityName);
	if (!city || !inCity(row, city) || !row["Business (DBA-Does Business As) Name"].trim()) return null;
	const violations = [];
	for (let number = 1; number <= VIOLATION_COUNT; number++) {
		const count = Number(row[`Violation ${String(number).padStart(2, "0")}`]);
		const text = VIOLATION_TEXT[number];
		if (!(count > 0) || !text) continue;
		violations.push({ text: count > 1 ? `${text} (x${count})` : text, severity: null });
	}
	return {
		id: `${row["Inspection Number"]}-${row["Visit Number"]}`,
		restaurant: row["Business (DBA-Does Business As) Name"],
		address: row["Location Address"],
		date: row["Inspection Date"],
		score: null,
		result: row["Inspection Disposition"],
		violations,
		notes: ""
	};
}

export function priorYearFile(since) {
	const year = Number(since.slice(0, 4));
	const start = Number(since.slice(5, 7)) >= FISCAL_YEAR_START_MONTH ? year : year - 1;
	const twoDigits = value => String(value % 100).padStart(2, "0");
	return `fdinspi_${twoDigits(start)}${twoDigits(start + 1)}.xlsx`;
}

let priorYearRows = null;

async function readPriorYear(http, since, log) {
	const response = await http.request(`${BASE_URL}/hr/inspections/${priorYearFile(since)}`);
	const rows = await xlsxRows(response.body);
	const byCity = new Map(cities.map(city => [city.name, []]));
	let total = 0;
	for (const row of xlsxObjects(rows)) {
		total++;
		for (const city of cities) {
			if (inCity(row, city)) byCity.get(city.name).push(row);
		}
	}
	log(`read ${total} prior year rows`);
	return byCity;
}

function loadPriorYear(http, since, log) {
	priorYearRows ??= readPriorYear(http, since, log);
	return priorYearRows;
}

export async function fetchCity(slug, { since, http, write, log }) {
	const city = cities.find(entry => entry.slug === slug);
	const response = await http.request(`${BASE_URL}/sto/file_download/extracts/${city.district}fdinspi.csv`);
	const current = csvObjects(response.text());
	const previous = (await loadPriorYear(http, since, log)).get(city.name);
	let count = 0;
	for (const row of [...previous, ...current]) {
		const fields = parseFloridaRow(row, city.name);
		if (!fields) continue;
		write(fields);
		count++;
	}
	log(`read ${count} rows (${previous.length} from the prior year file)`);
}
