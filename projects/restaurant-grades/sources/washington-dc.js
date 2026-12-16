import { cleanText } from "../fetch/record.js";

export const cities = [{ slug: "washington-dc", name: "Washington, DC", state: "DC", hasNotes: true }];

const ORIGIN = "https://dc.healthinspections.us";
const LIST_PATH = "/?a=inspections&alpha=";
const REPORT_PATH = "/lib/mod/inspection/paper/_paper_food_inspection_report.cfm?wguid=1367&wgunm=sysact&wgdmn=431&inspectionID=";
const ALPHAS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const SEVERITIES = { P: "priority", Pf: "priority foundation" };
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const FOOD_TYPES = new Set(["restaurant total", "delicatessen", "caterer", "food service", "food establishment", "bakery", "mobile vending", "mobile-food prep", "bar"]);
const CORRECT_WITHIN = /\s*\(\s*CORRECT [^)]*DAYS\s*\)/gi;
const IGNORED_COMMENT = /If you have any questions.*?inquiry details\./gi;
const CITATION = /\b25-A DCMR [\w.()-]+/g;

function decode(text) {
	return text
		.replace(/&#(\d+);/g, (match, code) => String.fromCharCode(Number(code)))
		.replace(/&(\w+);/g, (match, name) => ENTITIES[name] ?? match)
		.replace(/\uFFFD/g, "'");
}

function plainText(html) {
	return cleanText(decode(html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ")));
}

function listDate(text) {
	const match = text.match(/([A-Za-z]+) (\d{1,2}), (\d{4})/);
	const month = match ? MONTHS.indexOf(match[1].toLowerCase()) : -1;
	if (month < 0) return null;
	return `${match[3]}-${String(month + 1).padStart(2, "0")}-${match[2].padStart(2, "0")}`;
}

export function parseListPage(html, skippedTypes = new Map()) {
	const inspections = [];
	for (const block of html.split("<h3>").slice(1)) {
		const restaurant = plainText(block.match(/permitID=\d+[^>]*>([^<]*)</)?.[1] ?? "");
		const address = plainText(block.match(/<\/h3>([^<]*)</)?.[1] ?? "");
		const typeName = plainText(block.match(/Type:([^<]*)/)?.[1] ?? "");
		if (!FOOD_TYPES.has(typeName.toLowerCase())) {
			skippedTypes.set(typeName, (skippedTypes.get(typeName) ?? 0) + 1);
			continue;
		}
		for (const link of block.matchAll(/inspectionID=(\d+)[^>]*>([^<]*)</g)) {
			const date = listDate(link[2]);
			if (restaurant && date) inspections.push({ inspectionId: link[1], date, restaurant, address });
		}
	}
	return inspections;
}

export function parseReport(html) {
	const violations = [];
	const notes = [];
	const rows = html.matchAll(/<td class="b" valign="top" style="height:18px[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>[\s\S]*?<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/g);
	for (const row of rows) {
		const observation = plainText(row[1]).replace(/^\d+\.\s*-\s*/, "");
		const text = observation.replace(CORRECT_WITHIN, "").replace(/\s*\(Corrected On Site\)/gi, "");
		const code = plainText(row[2]).match(/(?:^|\s)(Pf?)$/)?.[1];
		violations.push({ text, severity: SEVERITIES[code] ?? "core" });
		notes.push(observation);
	}
	const comments = html.match(/Inspector Comments:<\/b>([\s\S]*?)<\/td>/)?.[1] ?? "";
	notes.push(plainText(comments).replace(IGNORED_COMMENT, "").replace(CITATION, ""));
	return { violations, notes: cleanText(notes.join(" ")), result: null };
}

export async function fetchCity(slug, { since, http, write, has, log }) {
	const pending = new Map();
	const skippedTypes = new Map();
	for (const alpha of ALPHAS) {
		const response = await http.request(`${ORIGIN}${LIST_PATH}${alpha}`);
		if (!response.ok) throw new Error(`list ${alpha} returned ${response.status}`);
		for (const inspection of parseListPage(response.text(), skippedTypes)) {
			if (inspection.date >= since) pending.set(inspection.inspectionId, inspection);
		}
	}
	for (const [type, permits] of skippedTypes) log(`skipping type: ${type || "(none)"} (${permits} permits)`);
	log(`${pending.size} inspections since ${since}`);
	let done = 0;
	for (const inspection of pending.values()) {
		if (!has(inspection.inspectionId)) {
			const response = await http.request(`${ORIGIN}${REPORT_PATH}${inspection.inspectionId}`);
			if (!response.ok) throw new Error(`report ${inspection.inspectionId} returned ${response.status}`);
			const { violations, notes, result } = parseReport(response.text());
			write({
				id: inspection.inspectionId,
				restaurant: inspection.restaurant,
				address: inspection.address,
				date: inspection.date,
				score: null,
				result,
				violations,
				notes
			});
		}
		if (++done % 100 === 0) log(`${done} of ${pending.size} reports`);
	}
	log("done");
}
