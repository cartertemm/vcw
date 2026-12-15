import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { readCsv } from './csv.js';
import { PLANE_TYPES } from './public/seats.js';

const STANDING_DATA_REPO = 'https://github.com/vradarserver/standing-data.git';
const AIRCRAFT_DB_URL = 'https://github.com/wiedehopf/tar1090-db/raw/refs/heads/csv/aircraft.csv.gz';
const CENSUS_URL = 'https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/cities/totals/sub-est2025.csv';
const CENSUS_POPULATION_COLUMN = 'POPESTIMATE2025';
const STATE_LEVEL = '040';
const PLACE_LEVEL = '162';
const BIGGEST_PLACES = 100;
const AIRLINE_CODE_LENGTH = 3;
const COORDINATE_DECIMALS = 4;
const BYTES_PER_MB = 1_000_000;
const PLACE_SUFFIX = / (city|town|village|municipality|metropolitan government|metro government|urban county|consolidated government|unified government)$/;
const OUT_DIR = new URL('./public/data/', import.meta.url);

function readCsvFiles(dir) {
	return readdirSync(dir, { recursive: true })
		.filter(name => name.endsWith('.csv'))
		.flatMap(name => readCsv(readFileSync(join(dir, name), 'utf8')));
}

const roundCoordinate = value => Number(Number(value).toFixed(COORDINATE_DECIMALS));

async function download(url) {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`${url} returned ${response.status}`);
	return Buffer.from(await response.arrayBuffer());
}

function buildRoutes(standingData) {
	const routes = {};
	for (const row of readCsvFiles(join(standingData, 'routes/schema-01'))) {
		if (row.Code.length !== AIRLINE_CODE_LENGTH) continue;
		routes[row.Code] ??= {};
		routes[row.Code][row.Number] = row.AirportCodes;
	}
	return routes;
}

function buildAirports(standingData, routes) {
	const used = new Set();
	for (const flights of Object.values(routes)) {
		for (const codes of Object.values(flights)) {
			for (const code of codes.split('-')) used.add(code);
		}
	}
	const countries = Object.fromEntries(readCsvFiles(join(standingData, 'countries/schema-01')).map(row => [row.ISO, row.Name]));
	const airports = {};
	for (const row of readCsvFiles(join(standingData, 'airports/schema-01'))) {
		if (!used.has(row.Code)) continue;
		airports[row.Code] = [
			row.Name,
			row.Location || row.Name,
			countries[row.CountryISO2] ?? row.CountryISO2,
			roundCoordinate(row.Latitude),
			roundCoordinate(row.Longitude),
		];
	}
	return airports;
}

function buildAirlines(standingData, routes) {
	const airlines = {};
	for (const row of readCsvFiles(join(standingData, 'airlines/schema-01'))) {
		if (routes[row.ICAO]) airlines[row.ICAO] = row.Name;
	}
	return airlines;
}

function buildPlanes(gzipped) {
	const planes = {};
	for (const line of gunzipSync(gzipped).toString('utf8').split('\n')) {
		const [icao24, , type] = line.split(';');
		if (PLANE_TYPES[type]) planes[icao24.toLowerCase()] = type;
	}
	return planes;
}

function buildPopulations(csvText) {
	const rows = readCsv(csvText);
	const population = row => Number(row[CENSUS_POPULATION_COLUMN]);
	const states = rows
		.filter(row => row.SUMLEV === STATE_LEVEL)
		.map(row => ({ name: row.NAME, kind: 'state', population: population(row) }));
	const places = rows
		.filter(row => row.SUMLEV === PLACE_LEVEL)
		.sort((a, b) => population(b) - population(a))
		.slice(0, BIGGEST_PLACES)
		.map(row => ({
			name: `${row.NAME.replace(' (balance)', '').replace(PLACE_SUFFIX, '')}, ${row.STNAME}`,
			kind: 'city',
			population: population(row),
		}));
	return [...states, ...places];
}

function write(name, value) {
	const text = JSON.stringify(value);
	writeFileSync(new URL(`${name}.json`, OUT_DIR), text);
	console.log(`${name}.json: ${Object.keys(value).length} entries, ${(text.length / BYTES_PER_MB).toFixed(1)} MB`);
}

async function main() {
	mkdirSync(OUT_DIR, { recursive: true });
	const workDir = mkdtempSync(join(tmpdir(), 'whos-flying-'));
	try {
		const standingData = join(workDir, 'standing-data');
		execFileSync('git', ['clone', '--depth', '1', '--quiet', STANDING_DATA_REPO, standingData], { stdio: 'inherit' });
		const routes = buildRoutes(standingData);
		write('routes', routes);
		write('airports', buildAirports(standingData, routes));
		write('airlines', buildAirlines(standingData, routes));
		write('planes', buildPlanes(await download(AIRCRAFT_DB_URL)));
		write('populations', buildPopulations((await download(CENSUS_URL)).toString('utf8')));
	} finally {
		rmSync(workDir, { recursive: true, force: true });
	}
}

await main();
