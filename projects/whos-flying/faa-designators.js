import { titleCase } from './aircraft-models.js';

export const FAA_DESIGNATORS_URL = 'https://www.faa.gov/air_traffic/publications/atpubs/cnt_html/chap3_section_3.html';
const ROW = /<tr[^>]*>([\s\S]*?)<\/tr>/g;
const CELL = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g;
const DESIGNATOR = /^[A-Z]{3}$/;
const DOING_BUSINESS_AS = /.*\b(DBA|D\/B\/A)\s+/;
const PLACE_IN_PARENTHESES = /\s*\([^)]*\)/g;
const LEGAL_SUFFIX = /,?\s+(INC|LLC|L\.L\.C|LTD|LIMITED|CORP|CORPORATION|CO|COMPANY|PLC|LP|GMBH|AG|S\.?A)\.?$/;

const cellText = html => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

export function cleanAirlineName(company) {
	let name = company.replace(DOING_BUSINESS_AS, '').replace(PLACE_IN_PARENTHESES, '').trim();
	while (LEGAL_SUFFIX.test(name)) name = name.replace(LEGAL_SUFFIX, '').trim();
	return titleCase(name.replace(/[,.]$/, ''));
}

export function parseDesignators(html) {
	const airlines = {};
	for (const [, row] of html.matchAll(ROW)) {
		const [code, company] = [...row.matchAll(CELL)].map(([, cell]) => cellText(cell));
		if (DESIGNATOR.test(code) && company) airlines[code] = cleanAirlineName(company);
	}
	return airlines;
}

export function mergeAirlineNames(standingNames, faaNames, scheduledRoutes) {
	const merged = { ...standingNames, ...faaNames };
	for (const code of Object.keys(scheduledRoutes)) {
		if (standingNames[code]) merged[code] = standingNames[code];
	}
	return merged;
}
