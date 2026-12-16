import { cleanText, toIsoDate } from "../fetch/record.js";
import { pdfToText } from "../fetch/tools.js";

export const cities = [{ slug: "oklahoma-city", name: "Oklahoma City", state: "OK", hasNotes: true }];

const HOST = "https://occhd.inspect2go33.com";
const PREFIXES = [..."abcdefghijklmnopqrstuvwxyz0123456789"];
const FORM_ID = "1";
const LAST_PRIORITY_ITEM = 35;
const REQUESTS_PER_SESSION = 400;
const FORM_HEADER = { "Content-Type": "application/x-www-form-urlencoded" };
const AJAX_HEADER = { "X-Requested-With": "XMLHttpRequest" };
const TRAILING_DATE = /\s\d{2}\/\d{2}\/\d{4}\s*$/;
const DATE_ONLY = /^\s*\d{2}\/\d{2}\/\d{4}\s*$/;
const PAGE_HEADER = /^(Oklahoma State|123 Robert|Oklahoma City OK|Phone \(405\)|Consumer|Food Inspection Report|State Code|Page \d+ of|Establishment .*\bDate \d|Item Number|Violations cited|Corrected By|Temperature Observations)/;
const LAST_ITEM = 58;
const PDF_MODE = { layout: false, raw: true };
const LABEL_SEPARATOR = "_";

export function parseToken(html) {
	return html.match(/name="__RequestVerificationToken"[^>]*value="([^"]+)"/)?.[1] ?? null;
}

export function parseAutoComplete(json) {
	return json.data.map(({ label, val }) => {
		const split = label.lastIndexOf(LABEL_SEPARATOR);
		return {
			estId: String(val),
			restaurant: split < 0 ? label : label.slice(0, split),
			address: split < 0 ? null : label.slice(split + 1)
		};
	});
}

export function parseGetAll(json) {
	return json.data.map(row => ({ id: String(row.id), date: toIsoDate(row.inspectionDate), purpose: row.purpose }));
}

function sectionLines(text, startPattern, endPattern) {
	const lines = text.split(/\r?\n/);
	const start = lines.findIndex(line => startPattern.test(line));
	if (start < 0) return [];
	const end = lines.findIndex((line, index) => index > start && endPattern.test(line));
	return lines.slice(start + 1, end < 0 ? undefined : end);
}

function parseObservations(text) {
	const violations = [];
	for (const line of sectionLines(text, /Corrective Action/, /PPM Value/)) {
		if (!line.trim() || DATE_ONLY.test(line) || PAGE_HEADER.test(line) || /Corrective Action/.test(line)) continue;
		const body = line.replace(TRAILING_DATE, "");
		const item = body.match(/^\s*(\d{1,2})\s+(\S.*)$/);
		const number = item ? Number(item[1]) : 0;
		const last = violations.at(-1)?.number ?? 0;
		if (number > last && number <= LAST_ITEM) violations.push({ number, text: item[2] });
		else if (violations.length) violations.at(-1).text += ` ${body}`;
	}
	return violations.map(({ number, text }) => ({ text: cleanText(text), severity: number <= LAST_PRIORITY_ITEM ? "priority" : "core" }));
}

function parseComments(text) {
	const lines = sectionLines(text, /General Comments:/, /Inspector Signature|RS\/RPS#/);
	return cleanText(lines.filter(line => !PAGE_HEADER.test(line)).join(" "));
}

function parseResult(text) {
	const followUp = text.match(/Follow-Up:\s*(Yes|No)/)?.[1];
	if (!followUp) return null;
	return followUp === "Yes" ? "Follow-up needed" : "No follow-up";
}

export function parseOkcReport(text) {
	const violations = parseObservations(text);
	const notes = cleanText([...violations.map(violation => violation.text), parseComments(text)].join(" "));
	return { violations, notes, result: parseResult(text) };
}

function createSession(http) {
	const jar = new Map();
	let token = null;
	let requests = 0;

	function remember(response) {
		for (const cookie of response.headers.getSetCookie?.() ?? []) {
			const [pair] = cookie.split(";");
			jar.set(pair.slice(0, pair.indexOf("=")), pair);
		}
	}

	async function send(path, { method = "GET", headers = {}, body } = {}) {
		const response = await http.request(`${HOST}${path}`, { method, body, cache: false, headers: { ...headers, Cookie: [...jar.values()].join("; ") } });
		remember(response);
		requests++;
		return response;
	}

	async function start() {
		jar.clear();
		const index = await send("/Public/Index");
		token = parseToken(index.text());
		if (!token) throw new Error("oklahoma-city: no verification token on /Public/Index");
		const body = new URLSearchParams({ Form: FORM_ID, __RequestVerificationToken: token }).toString();
		await send("/Public/Index", { method: "POST", headers: FORM_HEADER, body });
		requests = 0;
	}

	async function ready() {
		if (!token || requests >= REQUESTS_PER_SESSION) await start();
	}

	return {
		async autoComplete(prefix) {
			await ready();
			const body = new URLSearchParams({ prefix, Form: FORM_ID }).toString();
			const response = await send("/Public/AutoComplete", { method: "POST", headers: { ...FORM_HEADER, ...AJAX_HEADER, RequestVerificationToken: token }, body });
			return response.json();
		},
		async getAll(estId) {
			await ready();
			return (await send(`/Public/GetAll/${estId}?formId=${FORM_ID}`, { headers: AJAX_HEADER })).json();
		},
		async report(id) {
			await ready();
			return (await send(`/Public/GenerateFoodInspectionpdf?id=${id}`)).body;
		}
	};
}

export async function fetchCity(slug, { since, http, write, has, log }) {
	const session = createSession(http);
	const places = new Map();
	for (const prefix of PREFIXES) {
		for (const place of parseAutoComplete(await session.autoComplete(prefix))) places.set(place.estId, place);
	}
	log(`found ${places.size} places`);
	let done = 0;
	for (const place of places.values()) {
		for (const inspection of parseGetAll(await session.getAll(place.estId))) {
			if (!inspection.date || inspection.date < since || has(inspection.id)) continue;
			const report = parseOkcReport(await pdfToText(await session.report(inspection.id), PDF_MODE));
			write({ id: inspection.id, restaurant: place.restaurant, address: place.address, date: inspection.date, score: null, ...report });
		}
		if (++done % 100 === 0) log(`checked ${done} of ${places.size} places`);
	}
}
