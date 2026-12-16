import { htmlText } from "../fetch/html.js";
import { xlsxRows, pdfToText } from "../fetch/tools.js";

export const cities = [{ slug: "san-antonio", name: "San Antonio", state: "TX", hasNotes: true }];

const SITE = "https://www.sa.gov";
const INDEX_URL = `${SITE}/Directory/Departments/SAMHD/Reports-Statistics/Food-Establishment-Inspections`;
const GUID_PATTERN = /InspRpt\/(?:%7B|\{)([0-9A-F-]+)(?:%7D|\})/i;
const HTML_REPORT_PATTERN = /\/RestaurantReports\/\d+\/(\d+)\.html$/i;
const PDF_REPORT_URL = "https://accelainterface.sanantonio.gov/wsEHMediaRpt/api/InspRpt/";
const COLUMNS = {
	restaurant: /^establishment name$/i,
	address: /^establishment address$/i,
	date: /^inspection date$/i,
	score: /^total score$/i,
	link: /^link$/i
};
const EXCEL_EPOCH_DAYS = 25569;
const DAY_MS = 24 * 60 * 60 * 1000;
const LEFT_COLUMN_WIDTH = 15;
const RIGHT_COLUMN_INDENT = 30;
const LAST_PRIORITY_ITEM = 20;
const LAST_PRIORITY_FOUNDATION_ITEM = 33;

const ITEM_NAMES = [
	"Proper cooling time and temperature",
	"Proper Cold Holding temperature (41F/ 45F)",
	"Proper Hot Holding temperature (135F)",
	"Proper cooking time and temperature",
	"Proper reheating procedure for hot holding (165F in 2 Hours)",
	"Time as a Public Health Control; procedures & records",
	"Food and ice obtained from approved source; Food in good condition, safe, and unadulterated; parasite destruction",
	"Food Received at proper temperature",
	"Food Separated & protected, prevented during food preparation, storage, display, and tasting",
	"Food contact surfaces and Returnables; Cleaned and Sanitized at ppm/temperature",
	"Proper disposition of returned, previously served, reconditioned",
	"Management, food employees and conditional employees; knowledge, responsibilities, and reporting",
	"Proper use of restriction and exclusion; No discharge from eyes, nose, and mouth",
	"Hands cleaned and properly washed/ Gloves used properly",
	"No bare hand contact with ready to eat foods or approved alternate method properly followed (APPROVED Y/N)",
	"Pasteurized foods used; prohibited food not offered Pasteurized eggs used when required",
	"Food additives; approved and properly stored; Washing Fruits & Vegetables",
	"Toxic substances properly identified, stored and used",
	"Water from approved source; Plumbing installed; proper backflow device",
	"Approved Sewage/Wastewater Disposal System, proper disposal",
	"Person in charge present, demonstration of knowledge, and perform duties/ Certified Food Manager (CFM)",
	"Food Handler/ no unauthorized persons/ personnel",
	"Hot and Cold Water available; adequate pressure, safe",
	"Required records available (shellstock tags; parasite destruction); Package food labeling",
	"Compliance with Variance, Specialized Process, and HACCP plan; Variance obtained for specialized processing methods; manufacturer instructions (APPROVED Y/N)",
	"Posting of Consumer Advisories; raw or under cooked foods (Disclosure/Reminder/Buffet Plate)/ Allergen Label",
	"Proper cooling method used; Equipment Adequate to Maintain Product Temperature",
	"Proper Date Marking and disposition",
	"Thermometers provided, accurate, and calibrated; Chemical/ Thermal test strips",
	"Food Establishment Permit (Current and Valid, & Posted)",
	"Adequate handwashing facilities: Accessible and properly supplied, used",
	"Food and Non-food Contact surfaces cleanable, properly designed, constructed, and used",
	"Warewashing Facilities; installed, maintained, used/service sink or curb cleaning facility provided",
	"No Evidence of Insect contamination, rodent/other animals",
	"Personal Cleanliness/ eating, drinking or tobacco use",
	"Wiping Cloths; properly used and stored",
	"Environmental contamination",
	"Approved thawing method",
	"Utensils, equipment, & linens; properly used, stored, dried, & handled/ In use utensils; properly used",
	"Single-service & single-use articles; properly stored and used",
	"Original container labeling (Bulk Food)",
	"Non-Food Contact surfaces clean",
	"Adequate ventilation and lighting; designated areas used",
	"Garbage and Refuse properly disposed; facilities maintained",
	"Physical facilities installed, maintained, and clean",
	"Toilet Facilities; properly constructed, supplied, and clean",
	"Other Violations"
];

const BOILERPLATE = [
	/AN INSPECTION OF YOUR ESTABLISHMENT HAS BEEN MADE[,.] YOUR ATTENTION IS DIRECTED TO THE CONDITIONS OBSERVED AND/g,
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

function reportOf(link) {
	const guid = link?.match(GUID_PATTERN)?.[1];
	if (guid) return { id: guid, reportUrl: `${PDF_REPORT_URL}%7B${guid}%7D` };
	const number = link?.match(HTML_REPORT_PATTERN)?.[1];
	return number ? { id: number, reportUrl: link } : null;
}

export function parseWeek(rows) {
	const header = rows.findIndex(row => row.cells.some(cell => COLUMNS.restaurant.test(cell.trim())));
	if (header < 0) return [];
	const column = Object.fromEntries(Object.entries(COLUMNS).map(([name, pattern]) => [name, rows[header].cells.findIndex(cell => pattern.test(cell.trim()))]));
	const inspections = [];
	for (const row of rows.slice(header + 1)) {
		const report = reportOf(row.links[column.link]);
		if (!report || !row.cells[column.restaurant]) continue;
		inspections.push({
			...report,
			restaurant: row.cells[column.restaurant],
			address: row.cells[column.address],
			date: excelDate(row.cells[column.date]),
			score: row.cells[column.score]
		});
	}
	return inspections;
}

function observationLines(text) {
	const lines = text.split(/\r?\n/);
	const start = lines.findIndex(line => /OBSERVATIONS AND CORRECTIVE ACTIONS/.test(line));
	if (start < 0) return [];
	return lines
		.slice(start + 1)
		.map(line => line.replace(/\s+(?:Print:\s+)?(?:Title: Person in Charge|Samples NO # Collected:).*/, ""))
		.filter(line => line.slice(LEFT_COLUMN_WIDTH).search(/\S/) < RIGHT_COLUMN_INDENT);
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
	return { violations: violationsOf(items), notes: cleanNotes(words.join(" ")) };
}

function cleanNotes(text) {
	let notes = text;
	for (const pattern of BOILERPLATE) notes = notes.replace(pattern, " ");
	return notes.replace(/\s+/g, " ").trim();
}

function violationsOf(items) {
	return [...items].sort((a, b) => a - b).map(item => ({ text: ITEM_NAMES[item - 1], severity: severityOf(item) }));
}

export function parseSanAntonioHtmlReport(html) {
	const start = html.indexOf("OBSERVATIONS AND CORRECTIVE ACTIONS");
	if (start < 0) return { violations: [], notes: "" };
	const table = html.slice(start, html.indexOf("</table>", start));
	const items = new Set();
	const remarks = [];
	for (const [, itemCell, remarkCell] of table.matchAll(/<tr>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/gi)) {
		const item = Number(htmlText(itemCell));
		if (item >= 1 && item <= ITEM_NAMES.length) items.add(item);
		remarks.push(htmlText(remarkCell));
	}
	return { violations: violationsOf(items), notes: cleanNotes(remarks.join(" ")) };
}

async function readReport(inspection, http) {
	if (inspection.reportUrl.endsWith(".html")) {
		const report = await http.request(inspection.reportUrl);
		return report.ok ? { report, parsed: parseSanAntonioHtmlReport(report.text()) } : { report };
	}
	const report = await http.request(inspection.reportUrl, { cache: false });
	return report.ok ? { report, parsed: parseSanAntonioReport(await pdfToText(report.body)) } : { report };
}

export async function fetchCity(slug, { since, http, write, has, log }) {
	const index = await http.request(INDEX_URL);
	const weeks = parseIndex(index.text()).filter(week => week.weekEnd >= since);
	log(`${weeks.length} weekly files in the window`);
	let count = 0;
	for (const week of weeks) {
		const file = await http.request(week.url);
		for (const inspection of parseWeek(await xlsxRows(file.body))) {
			if (inspection.date < since || has(inspection.id)) continue;
			const { report, parsed } = await readReport(inspection, http);
			if (!parsed) {
				log(`skipped ${inspection.id}: status ${report.status}`);
				continue;
			}
			const { violations, notes } = parsed;
			if (!violations.length && notes && Number(inspection.score) < 100) log(`no item numbers found for ${inspection.id}`);
			write({ id: inspection.id, restaurant: inspection.restaurant, address: inspection.address, date: inspection.date, score: inspection.score, result: null, violations, notes });
			if (++count % 100 === 0) log(`${count} reports`);
		}
	}
	log(`${count} reports`);
}
