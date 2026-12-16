import { xlsxRows, pdfToText } from "../fetch/tools.js";

export const cities = [{ slug: "san-antonio", name: "San Antonio", state: "TX", hasNotes: true }];

const SITE = "https://www.sa.gov";
const INDEX_URL = `${SITE}/Directory/Departments/SAMHD/Reports-Statistics/Food-Establishment-Inspections`;
const GUID_PATTERN = /InspRpt\/(?:%7B|\{)([0-9A-F-]+)(?:%7D|\})/i;
const EXCEL_EPOCH_DAYS = 25569;
const DAY_MS = 24 * 60 * 60 * 1000;
const LEFT_COLUMN_WIDTH = 15;
const LAST_PRIORITY_ITEM = 20;
const LAST_PRIORITY_FOUNDATION_ITEM = 33;

const ITEM_NAMES = [
	"Proper cooling time and temperature",
	"Proper cold holding temperature",
	"Proper hot holding temperature",
	"Proper cooking time and temperature",
	"Proper reheating procedure for hot holding",
	"Time as a public health control",
	"Food and ice from an approved source",
	"Food received at proper temperature",
	"Food separated and protected",
	"Food contact surfaces cleaned and sanitized",
	"Proper disposition of returned or reconditioned food",
	"Management and employee knowledge, responsibilities and reporting",
	"Proper use of restriction and exclusion",
	"Hands cleaned and properly washed, gloves used properly",
	"No bare hand contact with ready to eat foods",
	"Pasteurized foods used",
	"Food additives approved and properly stored",
	"Toxic substances properly identified, stored and used",
	"Water from approved source, plumbing installed",
	"Approved sewage and wastewater disposal",
	"Person in charge present, knowledge shown and duties performed",
	"Food handler, no unauthorized persons",
	"Hot and cold water available",
	"Required records available, package food labeling",
	"Compliance with variance, specialized process and HACCP plan",
	"Consumer advisories posted",
	"Proper cooling method used, equipment adequate",
	"Proper date marking and disposition",
	"Thermometers provided, accurate and calibrated",
	"Food establishment permit current and posted",
	"Adequate handwashing facilities",
	"Food and non-food contact surfaces cleanable and properly designed",
	"Warewashing facilities installed and maintained",
	"No evidence of insects, rodents or other animals",
	"Personal cleanliness, eating, drinking or tobacco use",
	"Wiping cloths properly used and stored",
	"Environmental contamination",
	"Approved thawing method",
	"Utensils, equipment and linens properly used and stored",
	"Single-service and single-use articles",
	"Original container labeling",
	"Non-food contact surfaces clean",
	"Adequate ventilation and lighting",
	"Garbage and refuse properly disposed",
	"Physical facilities installed, maintained and clean",
	"Toilet facilities",
	"Other violations"
];

const BOILERPLATE = [
	/AN INSPECTION OF YOUR ESTABLISHMENT HAS BEEN MADE, YOUR ATTENTION IS DIRECTED TO THE CONDITIONS OBSERVED AND/g,
	/NOTED BELOW\./g,
	/Remarks:/g,
	/Report printed for signature\. Sign printed copy\./g,
	/POST BOTH PAGES OF THIS INSPECTION REPORT IN A LOCATION THAT IS CONSPICUOUS TO CONSUMERS/g,
	/Placards are (?:now )?issued to the establishment as part of the inspection process\. It is VOLUNTARY to post the placards\./g,
	/If you have any questions concerning[\s\S]*?4:30 p\.m\./g,
	/\*{2,}/g
];

function severityOf(item) {
	if (item <= LAST_PRIORITY_ITEM) return "priority";
	return item <= LAST_PRIORITY_FOUNDATION_ITEM ? "priority foundation" : "core";
}

function excelDate(serial) {
	return new Date(Math.round((Number(serial) - EXCEL_EPOCH_DAYS) * DAY_MS)).toISOString().slice(0, 10);
}

function isoDate(month, day, year) {
	return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

export function parseIndex(html) {
	const weeks = [];
	for (const match of html.matchAll(/<a\s[^>]*href="([^"]*\/files\/assets\/[^"]*\.xlsx)"[^>]*>([\s\S]*?)<\/a>/gi)) {
		const dates = [...match[2].matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)];
		if (!dates.length) continue;
		const [, month, day, year] = dates.at(-1);
		weeks.push({ url: new URL(match[1], SITE).href, weekEnd: isoDate(month, day, year) });
	}
	return weeks;
}

export function parseWeek(rows) {
	const header = rows.findIndex(row => /^establishment name/i.test(row.cells[0]));
	if (header < 0) return [];
	const inspections = [];
	for (const row of rows.slice(header + 1)) {
		const guid = row.links[5]?.match(GUID_PATTERN)?.[1];
		if (!guid || !row.cells[0]) continue;
		inspections.push({
			guid,
			restaurant: row.cells[0],
			address: row.cells[1],
			date: excelDate(row.cells[2]),
			score: row.cells[4]
		});
	}
	return inspections;
}

function observationLines(text) {
	const lines = text.split(/\r?\n/);
	const start = lines.findIndex(line => /OBSERVATIONS AND CORRECTIVE ACTIONS/.test(line));
	if (start < 0) return [];
	const rest = lines.slice(start + 1);
	const end = rest.findIndex(line => /Title: Person in Charge/.test(line));
	const kept = end < 0 ? rest : rest.slice(0, end + 1);
	return kept.map(line => line.replace(/\s+(?:Print:\s+)?Title: Person in Charge.*/, ""));
}

export function parseSanAntonioReport(text) {
	const items = new Set();
	const words = [];
	for (const line of observationLines(text)) {
		const left = line.slice(0, LEFT_COLUMN_WIDTH);
		const item = left.match(/^\s*(\d{1,2})\.\s*$/)?.[1];
		if (item && Number(item) >= 1 && Number(item) <= ITEM_NAMES.length) items.add(Number(item));
		words.push(line.slice(LEFT_COLUMN_WIDTH));
	}
	let notes = words.join(" ");
	for (const pattern of BOILERPLATE) notes = notes.replace(pattern, " ");
	const violations = [...items].sort((a, b) => a - b).map(item => ({ text: ITEM_NAMES[item - 1], severity: severityOf(item) }));
	return { violations, notes: notes.replace(/\s+/g, " ").trim() };
}

export async function fetchCity(slug, { since, http, write, has, log }) {
	const index = await http.request(INDEX_URL);
	const weeks = parseIndex(index.text()).filter(week => week.weekEnd >= since);
	log(`${weeks.length} weekly files in the window`);
	let count = 0;
	for (const week of weeks) {
		const file = await http.request(week.url);
		for (const inspection of parseWeek(await xlsxRows(file.body))) {
			if (inspection.date < since || has(inspection.guid)) continue;
			const report = await http.request(`https://accelainterface.sanantonio.gov/wsEHMediaRpt/api/InspRpt/%7B${inspection.guid}%7D`, { cache: false });
			if (!report.ok) {
				log(`skipped ${inspection.guid}: status ${report.status}`);
				continue;
			}
			const { violations, notes } = parseSanAntonioReport(await pdfToText(report.body));
			write({ id: inspection.guid, restaurant: inspection.restaurant, address: inspection.address, date: inspection.date, score: inspection.score, result: null, violations, notes });
			if (++count % 100 === 0) log(`${count} reports`);
		}
	}
	log(`${count} reports`);
}
