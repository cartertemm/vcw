import { listZip, unzipEntry } from "../fetch/tools.js";
import { csvObjects } from "../fetch/csv.js";
import { VIOLATION_TEXT } from "./florida-codes.js";

export const cities = [
	{ slug: "miami", name: "Miami", state: "FL", hasNotes: false, county: "Dade", district: 1 },
	{ slug: "tampa", name: "Tampa", state: "FL", hasNotes: false, county: "Hillsborough", district: 3 },
	{ slug: "jacksonville", name: "Jacksonville", state: "FL", hasNotes: false, county: "Duval", district: 5 }
];

const BASE_URL = "https://www2.myfloridalicense.com";
const PRIOR_YEAR_URL = `${BASE_URL}/hr/inspections/fdinspi_2526.xlsx`;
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

function cellValue(attributes, inner, shared) {
	const type = attributes.match(/\bt="([^"]+)"/)?.[1];
	const raw = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? "";
	return type === "s" ? shared[Number(raw)] ?? "" : decodeXml(raw);
}

function decodeXml(text) {
	return text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (match, code) => String.fromCharCode(Number(code))).replace(/&amp;/g, "&");
}

function columnIndex(ref) {
	return [...ref.match(/^[A-Z]+/)[0]].reduce((total, letter) => total * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

function sharedStrings(xml) {
	return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(match => decodeXml([...match[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(run => run[1]).join("")));
}

export function* xlsxObjects(sheet, shared) {
	let header = null;
	for (const rowMatch of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
		const cells = [];
		for (const cell of rowMatch[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
			cells[columnIndex(cell[1].match(/\br="([A-Z]+\d+)"/)[1])] = cellValue(cell[1], cell[2] ?? "", shared);
		}
		if (!header) {
			header = Array.from(cells, value => currentHeader((value ?? "").trim()));
			continue;
		}
		yield Object.fromEntries(header.map((key, index) => [key, cells[index] ?? ""]));
	}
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

let priorYearRows = null;

async function readPriorYear(http, log) {
	const response = await http.request(PRIOR_YEAR_URL);
	const buffer = response.body;
	const entries = await listZip(buffer);
	const shared = entries.includes("xl/sharedStrings.xml") ? sharedStrings((await unzipEntry(buffer, "xl/sharedStrings.xml")).toString("utf8")) : [];
	const sheet = (await unzipEntry(buffer, "xl/worksheets/sheet1.xml")).toString("utf8");
	const byCity = new Map(cities.map(city => [city.name, []]));
	let total = 0;
	for (const row of xlsxObjects(sheet, shared)) {
		total++;
		for (const city of cities) {
			if (inCity(row, city)) byCity.get(city.name).push(row);
		}
	}
	log(`read ${total} prior year rows`);
	return byCity;
}

function loadPriorYear(http, log) {
	priorYearRows ??= readPriorYear(http, log);
	return priorYearRows;
}

export async function fetchCity(slug, { http, write, log }) {
	const city = cities.find(entry => entry.slug === slug);
	const response = await http.request(`${BASE_URL}/sto/file_download/extracts/${city.district}fdinspi.csv`);
	const current = csvObjects(response.text());
	const previous = (await loadPriorYear(http, log)).get(city.name);
	let count = 0;
	for (const row of [...previous, ...current]) {
		const fields = parseFloridaRow(row, city.name);
		if (!fields) continue;
		write(fields);
		count++;
	}
	log(`read ${count} rows (${previous.length} from the prior year file)`);
}
