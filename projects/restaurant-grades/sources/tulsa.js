import { cleanText, toIsoDate } from "../fetch/record.js";

export const cities = [{ slug: "tulsa", name: "Tulsa", state: "OK", hasNotes: true }];

const HOST = "https://ok.healthinspections.us/tulsa/";
const PAGE_SIZE = 500;
const FORM_HEADER = { "Content-Type": "application/x-www-form-urlencoded" };
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const SEVERITIES = [[/CDC/i, "risk factor"], [/Other/i, "foodborne illness"], [/General/i, "general"]];

function decodeEntities(text) {
	return text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (match, dec, hex, name) => {
		if (dec) return String.fromCodePoint(Number(dec));
		if (hex) return String.fromCodePoint(parseInt(hex, 16));
		return ENTITIES[name.toLowerCase()] ?? match;
	});
}

function htmlText(html) {
	return cleanText(decodeEntities(html.replace(/<[^>]*>/g, " ")));
}

export function decodeLink(href) {
	const query = href.slice(href.indexOf("?") + 1);
	return Object.fromEntries(new URLSearchParams(Buffer.from(query, "base64").toString("utf8")));
}

export function parseResults(html) {
	const total = Number(html.match(/of\s*<strong>(\d+)<\/strong>/)?.[1] ?? 0);
	const facilityLinks = [...new Set([...html.matchAll(/href="(facility\.cfm\?[^"]+)"[^>]*class="resultMore"/g)].map(match => match[1]))];
	return { total, facilityLinks };
}

export function parseFacility(html) {
	return [...html.matchAll(/<a href="(facility\.cfm\?[^"]+)">Inspection Date:\s*([\d/]+)<\/a>/g)].map(([, link, date]) => ({
		link,
		inspectionId: decodeLink(link).inspectionID,
		date: toIsoDate(date)
	}));
}

function severityOf(heading) {
	return SEVERITIES.find(([pattern]) => pattern.test(heading))?.[1] ?? null;
}

function parseViolations(html) {
	const section = html.split('id="inspectionViolations"')[1]?.split(/<strong>Inspector Comments<\/strong>\s*<hr/)[0] ?? "";
	const violations = [];
	const comments = [];
	for (const category of section.split('<div id="violationTypes"').slice(1)) {
		const severity = severityOf(htmlText(category.split("</div>")[0]));
		for (const item of category.matchAll(/<li value="\d+">([\s\S]*?)<\/li>/g)) {
			const [title, comment] = item[1].split(/<strong>Inspector Comments<\/strong>/);
			violations.push({ text: htmlText(title), severity });
			if (comment) comments.push(htmlText(comment));
		}
	}
	return { violations, comments };
}

export function parseInspection(html) {
	const { violations, comments } = parseViolations(html);
	const overall = html.match(/<strong>Inspector Comments<\/strong>\s*<hr[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? "";
	return {
		restaurant: htmlText(html.match(/<h3>([\s\S]*?)<\/h3>/)?.[1] ?? ""),
		address: htmlText(html.match(/Location:([\s\S]*?)<br/)?.[1] ?? ""),
		violations,
		notes: cleanText([...comments, htmlText(overall)].join(" ")),
		result: htmlText(html.match(/Inspection Result:<\/td>\s*<td>([\s\S]*?)<\/td>/)?.[1] ?? "") || null
	};
}

function usDate(date) {
	const [year, month, day] = date.split("-");
	return `${month}/${day}/${year}`;
}

export async function fetchCity(slug, { since, http, write, has, log }) {
	const index = await http.request(`${HOST}index.cfm`, { cache: false });
	const Cookie = index.headers.getSetCookie().map(cookie => cookie.split(";")[0]).join("; ");
	const page = async path => (await http.request(`${HOST}${path}`, { headers: { Cookie } })).text();
	const today = new Date().toLocaleDateString("en-CA");
	let total = Infinity;
	let facilities = 0;
	let inspections = 0;
	for (let startrow = 1; startrow <= total; startrow += PAGE_SIZE) {
		const body = new URLSearchParams({
			startrow: String(startrow), source: "advanced", precision: "LIKE",
			startDate: `${usDate(since)} 00:00 AM`, endDate: `${usDate(today)} 00:00 AM`,
			establishmentClass: "ANY", maxrows: String(PAGE_SIZE), establishment: "", address: "", zipcode: "ANY", Search: "Search"
		}).toString();
		const results = parseResults((await http.request(`${HOST}index.cfm`, { method: "POST", cache: false, headers: { ...FORM_HEADER, Cookie }, body })).text());
		total = results.total;
		log(`results page at row ${startrow} of ${total}`);
		for (const facilityLink of results.facilityLinks) {
			facilities++;
			for (const inspection of parseFacility(await page(facilityLink))) {
				if (!inspection.date || inspection.date < since) continue;
				inspections++;
				if (has(inspection.inspectionId)) continue;
				write({ id: inspection.inspectionId, date: inspection.date, score: null, ...parseInspection(await page(inspection.link)) });
			}
		}
		log(`checked ${facilities} facilities, ${inspections} inspections since ${since}`);
	}
}
