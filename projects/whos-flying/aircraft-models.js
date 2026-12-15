import { gunzipSync } from 'node:zlib';

export const AIRCRAFT_DB_URL = 'https://github.com/wiedehopf/tar1090-db/raw/refs/heads/csv/aircraft.csv.gz';
const FIELD_SEPARATOR = ';';
const FIELD = { id: 0, registration: 1, flags: 3, description: 4, owner: 6 };
const PIA_FLAG = 2;
const LADD_FLAG = 3;
const ALL_CAPS_WORD = /\b[A-Z]{4,}\b/g;
const SUFFIX_AFTER_COMMA = /,\s*(INC|LLC|LTD|CORP|CO|LP|LLP|PLC)\b/g;
const COMPANY_WORD = /\b(INC|LLC|CORP|CORPORATION|CO|COMPANY|LTD|LIMITED|LP|LLP|PLC|GMBH|AG|SA|AIRLINES?|AIRWAYS|AVIATION|AIR|AIRCRAFT|JETS?|FLIGHT|AEROSPACE|HELICOPTERS?|COLLEGE|UNIVERSITY|HOSPITAL|HEALTH|MEDICAL|SHERIFF|POLICE|DEPARTMENT|DEPT|STATE|COUNTY|CITY)\b/;
const NOT_A_COMPANY = /\b(TRUST|TRUSTEE|DBA|REPORTED|PENDING|EXPIRED)\b/;
const N_NUMBER = /\bN\d[0-9A-Z]{0,4}\b/;
const NUMBER_ONLY = /^[\d\s]+(INC|LLC|CORP|CO|LTD|LP)$/;
const LETTER_WORD = /\b[A-Z]+\b/g;
const KEEP_UPPER = new Set(['LLC', 'LLP', 'PLC', 'USA']);
const MINOR_WORDS = new Set(['OF', 'AND', 'THE', 'FOR', 'DE', 'DEL', 'DU', 'LA', 'Y']);
const MIN_TITLE_LENGTH = 3;
const MIN_REGISTRATION_MATCH = 3;

export function formatModel(description) {
	return description.replace(ALL_CAPS_WORD, word => word[0] + word.slice(1).toLowerCase());
}

export function titleCase(name) {
	return name.replace(LETTER_WORD, (word, offset) => {
		if (offset > 0 && MINOR_WORDS.has(word)) return word.toLowerCase();
		if (word.length < MIN_TITLE_LENGTH || KEEP_UPPER.has(word)) return word;
		return word[0] + word.slice(1).toLowerCase();
	});
}

export function companyName(owner, registration, flags) {
	if (!owner || flags?.[PIA_FLAG] === '1' || flags?.[LADD_FLAG] === '1') return null;
	const name = owner.replace(SUFFIX_AFTER_COMMA, ' $1').replace(/\s+/g, ' ').trim();
	const parts = name.split(',').map(part => part.trim());
	if (NOT_A_COMPANY.test(name) || N_NUMBER.test(name) || NUMBER_ONLY.test(name)) return null;
	if (parts.some(part => !COMPANY_WORD.test(part))) return null;
	const registrationTail = (registration ?? '').replace(/^N/, '');
	if (registrationTail.length >= MIN_REGISTRATION_MATCH && name.includes(registrationTail)) return null;
	return titleCase(parts.join(', '));
}

export function parseAircraftDb(gzipped) {
	const details = new Map();
	for (const line of gunzipSync(gzipped).toString('utf8').split('\n')) {
		const fields = line.split(FIELD_SEPARATOR);
		const description = fields[FIELD.description];
		const operator = companyName(fields[FIELD.owner], fields[FIELD.registration], fields[FIELD.flags]);
		if (description || operator) {
			details.set(fields[FIELD.id].toLowerCase(), { model: description ? formatModel(description) : null, operator });
		}
	}
	return details;
}

export async function loadAircraftDetails() {
	const response = await fetch(AIRCRAFT_DB_URL);
	if (!response.ok) throw new Error(`Aircraft database download failed: ${response.status}`);
	return parseAircraftDb(Buffer.from(await response.arrayBuffer()));
}

export function addPlaneDetails(snapshot, details) {
	return {
		...snapshot,
		planes: snapshot.planes.map(plane => {
			const known = details.get(plane.id);
			return { ...plane, model: known?.model ?? null, operator: known?.operator ?? null };
		}),
	};
}
