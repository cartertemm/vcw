import { gunzipSync } from 'node:zlib';

export const AIRCRAFT_DB_URL = 'https://github.com/wiedehopf/tar1090-db/raw/refs/heads/csv/aircraft.csv.gz';
const FIELD_SEPARATOR = ';';
const ID_FIELD = 0;
const DESCRIPTION_FIELD = 4;
const ALL_CAPS_WORD = /\b[A-Z]{4,}\b/g;

export function formatModel(description) {
	return description.replace(ALL_CAPS_WORD, word => word[0] + word.slice(1).toLowerCase());
}

export function parseAircraftDb(gzipped) {
	const models = new Map();
	for (const line of gunzipSync(gzipped).toString('utf8').split('\n')) {
		const fields = line.split(FIELD_SEPARATOR);
		const description = fields[DESCRIPTION_FIELD];
		if (description) models.set(fields[ID_FIELD].toLowerCase(), formatModel(description));
	}
	return models;
}

export async function loadAircraftModels() {
	const response = await fetch(AIRCRAFT_DB_URL);
	if (!response.ok) throw new Error(`Aircraft database download failed: ${response.status}`);
	return parseAircraftDb(Buffer.from(await response.arrayBuffer()));
}

export function addModels(snapshot, models) {
	return { ...snapshot, planes: snapshot.planes.map(plane => ({ ...plane, model: models.get(plane.id) ?? null })) };
}
