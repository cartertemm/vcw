import { MIN_GAP_MS } from "../fetch/http.js";
import { cleanText, toIsoDate } from "../fetch/record.js";

export const cities = [{ slug: "charlotte", name: "Charlotte", state: "NC", hasNotes: true }];

const PAGE_URL = "https://public.cdpehs.com/NCENVPBL/ESTABLISHMENT/ShowESTABLISHMENTTablePage.aspx?ESTTST_CTY=60";
const FIELD = "ctl00$PageContent$";
const RESTAURANT_TYPE = "1";
const CITY = "CHARLOTTE";
const PAGE_SIZE = "100";
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: "\"", nbsp: " " };

function decode(html) {
	return cleanText(html
		.replace(/<br\s*\/?>/gi, " ")
		.replace(/<[^>]+>/g, "")
		.replace(/&(#\d+|\w+);/g, (match, name) => name[0] === "#" ? String.fromCharCode(Number(name.slice(1))) : ENTITIES[name] ?? match));
}

function cells(html) {
	return [...html.matchAll(/<td class="ttc"[^>]*>([\s\S]*?)<\/td>/g)].map(match => match[1]);
}

function usDate(isoDate) {
	const [year, month, day] = isoDate.split("-");
	return `${month}/${day}/${year}`;
}

export function parseHiddenFields(html) {
	const value = name => html.match(new RegExp(`id="${name}" value="([^"]*)"`))?.[1];
	return { viewState: value("__VIEWSTATE"), generator: value("__VIEWSTATEGENERATOR") };
}

export function parseGridPage(html) {
	const rows = html.split(/<tr><td id="[^"]*_ViolDtlRow"/).slice(1).map(chunk => {
		const target = chunk.match(/__doPostBack\(&#39;([^&]*\$ViolationDetails)&#39;/)[1];
		const [date, restaurant, address, stateId, , score, grade] = cells(chunk);
		return {
			target,
			id: `${decode(stateId)}-${toIsoDate(decode(date))}`,
			restaurant: decode(restaurant),
			address: decode(address.split(/<br/i)[0]),
			date: decode(date),
			score: decode(score),
			result: decode(grade)
		};
	});
	return { rows, totalPages: Number(html.match(/_TotalPages">(\d+)/)?.[1] ?? 0) };
}

export function parseViolationPage(html) {
	if (!/action="[^"]*ShowVIOLATIONTable\.aspx/.test(html)) throw new Error("not a violation page, the session may have expired");
	const notes = [decode(html.match(/INSPECTION_COMMENTSLabel[\s\S]*?<td class="dfv"[^>]*>([\s\S]*?)<\/td>/)?.[1] ?? "")];
	const violations = [];
	for (const [, row] of html.matchAll(/<tr id="[^"]*INSPECTION_VIOLATIONTableControlRepeater_ctl\d+_\w+">([\s\S]*?)<\/tr>/g)) {
		const rowCells = cells(row).map(decode);
		violations.push({ text: rowCells[2], severity: null });
		notes.push(rowCells[6]);
	}
	return { violations, notes: notes.filter(Boolean).join(" ") };
}

export async function fetchCity(slug, { since, http, write, has, log }) {
	const first = await http.request(PAGE_URL, { cache: false });
	const cookie = first.headers.get("set-cookie")?.match(/ASP\.NET_SessionId=[^;]+/)?.[0];
	if (!cookie) throw new Error("no ASP.NET session cookie");
	const filters = {
		[`${FIELD}INSPECTION_DATEFromFilter`]: usDate(since),
		[`${FIELD}INSPECTION_DATEToFilter`]: usDate(new Date().toISOString().slice(0, 10)),
		[`${FIELD}EST_TYPE_IDFilter`]: RESTAURANT_TYPE,
		[`${FIELD}PREMISE_CITYFilter`]: CITY,
		[`${FIELD}Pagination$_PageSize`]: PAGE_SIZE
	};
	async function post(html, fields) {
		const { viewState, generator } = parseHiddenFields(html);
		const body = new URLSearchParams({ __EVENTTARGET: "", __EVENTARGUMENT: "", __VIEWSTATE: viewState, __VIEWSTATEGENERATOR: generator, ...filters, ...fields });
		const response = await http.request(PAGE_URL, {
			method: "POST",
			cache: false,
			body: body.toString(),
			headers: { Cookie: cookie, "Content-Type": "application/x-www-form-urlencoded" }
		});
		return response.text();
	}
	let grid = await post(first.text(), { __EVENTTARGET: `${FIELD}FilterButton$_Button` });
	let totalPages = 1;
	for (let page = 1; page <= totalPages; page++) {
		grid = await post(grid, { __EVENTTARGET: `${FIELD}Pagination$_PageSizeButton`, [`${FIELD}Pagination$_CurrentPage`]: String(page) });
		const parsed = parseGridPage(grid);
		totalPages = parsed.totalPages;
		for (const { target, ...fields } of parsed.rows) {
			if (has(fields.id)) continue;
			write({ ...fields, ...parseViolationPage(await post(grid, { __EVENTTARGET: target })) });
			// The postback answers with a redirect that fetch follows, so it is two requests.
			await new Promise(resolve => setTimeout(resolve, MIN_GAP_MS));
		}
		log(`page ${page} of ${totalPages}`);
	}
}
