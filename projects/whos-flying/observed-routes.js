import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { bearingDeg, detourKm, scheduledRouteCodes } from './public/stats.js';

const AIRLINE_CALLSIGN = /^[A-Z]{3}\d/;
const AIRPORT_CODE = /^[A-Z0-9]{4}$/;
const SECONDS_PER_DAY = 86_400;
const MS_PER_SECOND = 1000;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = SECONDS_PER_DAY * MS_PER_SECOND;
const WINDOW_SECONDS = 2 * 60 * 60;
const SIMILAR_DETOUR_KM = 50;
const DEGREES_IN_CIRCLE = 360;
const LAT = 3;
const LON = 4;

export function utcDayStart(timeMs) {
	return Math.floor(timeMs / MS_PER_DAY) * SECONDS_PER_DAY;
}

export function msUntilUtcHour(timeMs, hour) {
	const target = utcDayStart(timeMs) * MS_PER_SECOND + hour * MS_PER_HOUR;
	return target > timeMs ? target - timeMs : target + MS_PER_DAY - timeMs;
}

export function legsFromFlights(flights) {
	const legs = {};
	for (const flight of flights) {
		const callsign = (flight.callsign ?? '').trim();
		const from = flight.estDepartureAirport ?? '';
		const to = flight.estArrivalAirport ?? '';
		if (!AIRLINE_CALLSIGN.test(callsign) || !AIRPORT_CODE.test(from) || !AIRPORT_CODE.test(to) || from === to) continue;
		legs[callsign] ??= [];
		if (!legs[callsign].some(([knownFrom, knownTo]) => knownFrom === from && knownTo === to)) legs[callsign].push([from, to]);
	}
	return legs;
}

export async function fetchDayLegs(fetchFlights, dayStart) {
	const flights = [];
	for (let begin = dayStart; begin < dayStart + SECONDS_PER_DAY; begin += WINDOW_SECONDS) {
		flights.push(...await fetchFlights(begin, begin + WINDOW_SECONDS));
	}
	return legsFromFlights(flights);
}

const location = row => ({ lat: row[LAT], lon: row[LON] });

function angleBetween(a, b) {
	const difference = Math.abs(a - b) % DEGREES_IN_CIRCLE;
	return Math.min(difference, DEGREES_IN_CIRCLE - difference);
}

export function chooseLeg(plane, legs, airports) {
	const scored = legs
		.filter(([from, to]) => airports[from] && airports[to])
		.map(([from, to]) => {
			const destination = location(airports[to]);
			const headingOff = plane.track == null ? 0 : angleBetween(bearingDeg(plane.lat, plane.lon, destination.lat, destination.lon), plane.track);
			return { from, to, detour: detourKm(location(airports[from]), plane, destination), headingOff };
		});
	if (!scored.length) return null;
	const best = Math.min(...scored.map(leg => leg.detour));
	return scored.filter(leg => leg.detour <= best + SIMILAR_DETOUR_KM).sort((a, b) => a.headingOff - b.headingOff)[0];
}

export function addObservedRoutes(snapshot, legsByCallsign, airports, routes) {
	return {
		...snapshot,
		planes: snapshot.planes.map(plane => {
			const legs = legsByCallsign[plane.callsign];
			if (!legs || scheduledRouteCodes(routes, plane.callsign)) return plane;
			const leg = chooseLeg(plane, legs, airports);
			if (!leg) return plane;
			return { ...plane, observedRoute: { codes: `${leg.from}-${leg.to}`, airports: { [leg.from]: airports[leg.from], [leg.to]: airports[leg.to] } } };
		}),
	};
}

export function createObservedRouteStore({ fetchFlights, cacheFile, now = Date.now, logError = console.error }) {
	let cache = { dayStart: null, legs: {} };

	async function load() {
		try {
			cache = JSON.parse(await readFile(cacheFile, 'utf8'));
		} catch (error) {
			if (error.code !== 'ENOENT') logError(error);
		}
	}

	async function refreshIfStale() {
		const yesterday = utcDayStart(now()) - SECONDS_PER_DAY;
		if (cache.dayStart >= yesterday) return;
		try {
			cache = { dayStart: yesterday, legs: await fetchDayLegs(fetchFlights, yesterday) };
			await mkdir(dirname(cacheFile), { recursive: true });
			await writeFile(cacheFile, JSON.stringify(cache));
		} catch (error) {
			logError(error);
		}
	}

	return { load, refreshIfStale, legs: () => cache.legs };
}
