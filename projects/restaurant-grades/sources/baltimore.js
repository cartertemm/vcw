import { cleanText, toIsoDate } from "../fetch/record.js";
import { pdfToText } from "../fetch/tools.js";

export const cities = [{ slug: "baltimore", name: "Baltimore", state: "MD", hasNotes: true }];

const BASE_URL = "https://baltimoreportal.jadian.com/";
const DISTRICT_COUNT = 14;
const RESULTS_GRID = "ctl00$MainContent$GridViewPortal";
const DETAIL_GRID = "ctl00$MainContent$GridViewReport";
const DISTRICT_FIELD = "ctl00$FeaturedContent$ListDistrict";
const MAX_REDIRECTS = 5;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const OBSERVATIONS_HEADER = "OBSERVATIONS AND CORRECTIVE ACTIONS";
const SKIPPED_BLOCKS = [
	{ start: /Person-in-charge\s+Inspector \(Print\)/, end: /Establishment Copy/ },
	{ start: /Any person aggrieved/, end: /\[Health Code/ }
];
const SKIPPED_LINE = /^\s*Number\s+Violations\s*$|Violations cited in this report must be corrected/;
const GUTTER = /^\s*(?:\d{1,2}[a-z]?(?=\s{2,}|$))?\s*(?:[^\x00-\x7F](?=\s|$))?/;
const CORRECTED_ON_SITE = /Corrected\s+On\s+Site:\s*\[[^\]]*\]/;
const CITATION = /\[\d/;

function decodeHtml(text) {
	return text.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (match, code) => String.fromCharCode(Number(code))).replace(/&amp;/g, "&");
}

function spanText(html, id) {
	const match = html.match(new RegExp(`id="${id}"[^>]*>([^<]*)<`));
	return match ? cleanText(decodeHtml(match[1])) : "";
}

export function parseFormState(html) {
	return Object.fromEntries([...html.matchAll(/<input type="hidden" name="(__[A-Z]+)" id="__[A-Z]+" value="([^"]*)"/g)].map(match => [match[1], decodeHtml(match[2])]));
}

export function parseFacilityGrid(html) {
	return [...html.matchAll(/id="MainContent_GridViewPortal_lbllink_(\d+)"[^>]*__doPostBack\(&#39;([^&]+)&#39;/g)].map(([, index, target]) => ({
		target,
		restaurant: spanText(html, `MainContent_GridViewPortal_lblName_${index}`),
		address: spanText(html, `MainContent_GridViewPortal_lblAddress_${index}`)
	}));
}

export function hasPage(html, grid, page) {
	return html.includes(`__doPostBack(&#39;${grid}&#39;,&#39;Page$${page}&#39;)`);
}

export function parseDetailGrid(html) {
	return [...html.matchAll(/id="MainContent_GridViewReport_LinkButtonID_(\d+)"[^>]*__doPostBack\(&#39;([^&]+)&#39;,&#39;&#39;\)">([^<]+)</g)].map(([, index, target, date]) => {
		const label = spanText(html, `MainContent_GridViewReport_lblName_${index}`);
		const split = label.lastIndexOf(" - ");
		return { target, date: toIsoDate(date), restaurant: cleanText(label.slice(0, split)), address: cleanText(label.slice(split + 3)) };
	});
}

function observationText(text) {
	const start = text.indexOf(OBSERVATIONS_HEADER);
	if (start < 0) return "";
	const kept = [];
	let skipUntil = null;
	for (const line of text.slice(start).split(/\r?\n/).slice(1)) {
		const clean = line.replace(/\f/g, "");
		if (skipUntil) {
			if (skipUntil.test(clean)) skipUntil = null;
			continue;
		}
		const block = SKIPPED_BLOCKS.find(candidate => candidate.start.test(clean));
		if (block) {
			skipUntil = block.end;
			continue;
		}
		if (!SKIPPED_LINE.test(clean)) kept.push(clean.replace(GUTTER, ""));
	}
	return cleanText(kept.join(" "));
}

function capitalRuns(text) {
	const runs = [];
	let run = [];
	const finish = () => {
		while (run.length && !/[A-Z]{2}/.test(run[0])) run.shift();
		if (run.filter(word => /[A-Z]{2}/.test(word)).length >= 2) runs.push(run.join(" "));
		run = [];
	};
	for (const word of text.replace(/([a-z])([A-Z]{2,})/g, "$1 $2").replace(/[[\]]/g, " ").split(/\s+/)) {
		if (/[a-z]/.test(word)) finish();
		else if (word) run.push(word);
	}
	finish();
	return runs;
}

export function parseBaltimoreReport(text) {
	const section = observationText(text).replace(EMAIL, "");
	const violations = section.split(CORRECTED_ON_SITE).slice(0, -1).filter(part => CITATION.test(part)).map(part => ({ text: cleanText(part.split("[")[0]), severity: null }));
	return { violations, notes: capitalRuns(section).join(" ").replace(/\s+([.,])/g, "$1") };
}

export function inspectionIds(inspections, counts = new Map()) {
	return inspections.map(inspection => {
		const key = `${inspection.restaurant}|${inspection.address}|${inspection.date}`;
		const count = (counts.get(key) ?? 0) + 1;
		counts.set(key, count);
		return count === 1 ? key : `${key}|${count}`;
	});
}

export async function fetchCity(slug, { since, http, write, has, log }) {
	const cookies = new Map();
	async function send(path, form) {
		let url = BASE_URL + path;
		for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
			const headers = { Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; ") };
			const options = { cache: false, follow: false, headers };
			if (form && hop === 0) {
				headers["Content-Type"] = "application/x-www-form-urlencoded";
				Object.assign(options, { method: "POST", body: new URLSearchParams(form).toString() });
			}
			const response = await http.request(url, options);
			for (const cookie of response.headers.getSetCookie()) {
				const [name, value] = cookie.split(";")[0].split("=");
				cookies.set(name, value);
			}
			const location = response.headers.get("location");
			if (response.status >= 300 && response.status < 400 && location) {
				url = new URL(location, url).href;
				continue;
			}
			if (response.status >= 500) throw new Error(`${response.status} from ${url}`);
			return response;
		}
		throw new Error(`more than ${MAX_REDIRECTS} redirects from ${BASE_URL}${path}`);
	}
	async function sendForPage(path, form) {
		const response = await send(path, form);
		if (!response.ok) throw new Error(`${response.status} from ${response.url}`);
		return response.text();
	}
	async function readFacility(facility, resultsState) {
		const counts = new Map();
		let response = await send("", { ...resultsState, __EVENTTARGET: facility.target, __EVENTARGUMENT: "" });
		for (let page = 1; ; page++) {
			if (!response.ok) {
				log(`skipped reports page ${page} for ${facility.restaurant}: ${response.status}`);
				return;
			}
			const detail = response.text();
			const detailState = parseFormState(detail);
			const inspections = parseDetailGrid(detail);
			const ids = inspectionIds(inspections, counts);
			for (const [index, inspection] of inspections.entries()) {
				const id = ids[index];
				if (inspection.date < since || has(id)) continue;
				const report = await send("Detail.aspx", { ...detailState, __EVENTTARGET: inspection.target, __EVENTARGUMENT: "" });
				if (!report.ok) {
					log(`skipped report ${id}: ${report.status}`);
					continue;
				}
				if (report.body.subarray(0, 4).toString() !== "%PDF") {
					log(`no PDF report for ${id}`);
					continue;
				}
				write({ id, restaurant: inspection.restaurant, address: inspection.address, date: inspection.date, score: null, result: null, ...parseBaltimoreReport(await pdfToText(report.body)) });
			}
			if (!inspections.length || inspections.at(-1).date < since || !hasPage(detail, DETAIL_GRID, page + 1)) return;
			response = await send("Detail.aspx", { ...detailState, __EVENTTARGET: DETAIL_GRID, __EVENTARGUMENT: `Page$${page + 1}` });
		}
	}
	const homeState = parseFormState(await sendForPage(""));
	const visitedNames = new Set();
	for (let number = 1; number <= DISTRICT_COUNT; number++) {
		const district = String(number).padStart(2, "0");
		let page = 1;
		let results = await sendForPage("", { ...homeState, [DISTRICT_FIELD]: district, "ctl00$FeaturedContent$Button1": "Search" });
		while (true) {
			const resultsState = parseFormState(results);
			for (const facility of parseFacilityGrid(results)) {
				if (visitedNames.has(facility.restaurant)) continue;
				visitedNames.add(facility.restaurant);
				await readFacility(facility, resultsState);
			}
			if (!hasPage(results, RESULTS_GRID, page + 1)) break;
			page++;
			results = await sendForPage("", { ...resultsState, [DISTRICT_FIELD]: district, __EVENTTARGET: RESULTS_GRID, __EVENTARGUMENT: `Page$${page}` });
		}
		log(`district ${district}: ${page} pages, ${visitedNames.size} names read so far`);
	}
}
