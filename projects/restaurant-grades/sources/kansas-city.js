import { cleanText, toIsoDate } from "../fetch/record.js";

export const cities = [{ slug: "kansas-city", name: "Kansas City", state: "MO", hasNotes: true }];

const BASE = "http://www.inspectionsonline.us/mo/usakansascity/inspect.nsf/";
const RESULT_CAP = 250;
const SPLIT_CHARACTERS = "abcdefghijklmnopqrstuvwxyz0123456789";
const TEST_ESTABLISHMENT = /paul'?s test/i;
const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": "\"", "&#39;": "'", "&nbsp;": " " };

function decode(html) {
	return cleanText(html.replace(/<[^>]*>/g, " ").replace(/&(?:amp|lt|gt|quot|nbsp|#39);/g, entity => ENTITIES[entity]));
}

export function splitTerms(term) {
	const prefix = term.replace(/\*$/, "");
	return [...SPLIT_CHARACTERS].map(character => `${prefix}${character}*`);
}

export function parseSearch(html) {
	const count = Number(html.match(/(\d+) documents? found/i)?.[1] ?? 0);
	const establishmentIds = [...new Set([...html.matchAll(/RestrictToCategory=([0-9A-F]{32})/gi)].map(match => match[1]))];
	return { count, establishmentIds };
}

export function parseEstablishmentPage(html) {
	const seen = new Set();
	const inspections = [];
	for (const match of html.matchAll(/pUNID=([0-9A-F]{32})>(\d{1,2}\/\d{1,2}\/\d{4})</gi)) {
		if (seen.has(match[1])) continue;
		seen.add(match[1]);
		inspections.push({ unid: match[1], date: toIsoDate(match[2]) });
	}
	return { inspections };
}

function parseViolation(row) {
	const text = decode(row.match(/<I>([\s\S]*?)<\/I>/i)?.[1] ?? "");
	const severity = decode(row.match(/<TD><B>([^<]*)<\/B><\/TD><TD><B>/i)?.[1] ?? "").toLowerCase() || "non-critical";
	const observation = row.match(/OBSERVATIONS (?:&amp;|&) CORRECTIVE ACTIONS:<\/B>([\s\S]*?)<\/TD>/i)?.[1] ?? "";
	const note = decode(observation).replace(/\*{3}.*?\*{3}/g, "").trim();
	return { violation: { text, severity }, note };
}

export function parseInspectionPage(html) {
	const restaurant = decode(html.match(/<TD[^>]*CLASS=h2>([\s\S]*?) - Inspection Report<\/TD>/i)?.[1] ?? "");
	const address = decode(html.match(/<TD>Address:<\/TD><TD[^>]*>([\s\S]*?)<\/TD>/i)?.[1] ?? "");
	const parsed = html.split(/<TR onMouseOver/i).slice(1).map(parseViolation);
	return {
		restaurant,
		address,
		violations: parsed.map(item => item.violation),
		notes: parsed.map(item => item.note).filter(Boolean).join(" ")
	};
}

function searchUrl(term) {
	const query = `[fld_Program] CONTAINS kw_Food AND ([fld_EstabName] CONTAINS ${term} OR [fld_FaciName] CONTAINS ${term})`;
	return `${BASE}SearchEstabNT?SearchView&Query=${encodeURIComponent(query)}&SearchOrder=4&SearchWV=TRUE&SearchFuzzy=FALSE&Count=5000`;
}

export async function fetchCity(slug, { since, http, write, has, log }) {
	const terms = [...SPLIT_CHARACTERS].flatMap(character => splitTerms(`${character}*`));
	const done = new Set();
	let written = 0;

	async function readEstablishment(id) {
		const page = await http.request(`${BASE}vw_InspectionsPubSumm-NT?OpenView&RestrictToCategory=${id}`);
		if (!page.ok) return log(`establishment ${id} returned ${page.status}`);
		for (const { unid, date } of parseEstablishmentPage(page.text()).inspections) {
			if (date < since || has(unid)) continue;
			const detail = await http.request(`${BASE}(ag_dspPubDetail)?OpenAgent&pUNID=${unid}`);
			if (!detail.ok) {
				log(`inspection ${unid} returned ${detail.status}`);
				continue;
			}
			const fields = parseInspectionPage(detail.text());
			if (!fields.restaurant || TEST_ESTABLISHMENT.test(fields.restaurant)) continue;
			write({ id: unid, ...fields, date, score: null, result: null });
			written++;
		}
	}

	while (terms.length) {
		const term = terms.shift();
		const response = await http.request(searchUrl(term));
		if (!response.ok) {
			log(`search ${term} returned ${response.status}`);
			continue;
		}
		const { count, establishmentIds } = parseSearch(response.text());
		if (count >= RESULT_CAP) terms.push(...splitTerms(term));
		for (const id of establishmentIds) {
			if (done.has(id)) continue;
			done.add(id);
			await readEstablishment(id);
		}
		log(`search ${term}: ${count} found, ${done.size} establishments, ${written} records written, ${terms.length} searches left`);
	}
}
