import { CARGO_AIRLINES, LOAD_FACTOR, PLANE_TYPES } from './seats.js';

const EARTH_RADIUS_KM = 6371;
const COMPASS_POINTS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const DEGREES_PER_COMPASS_POINT = 45;
const HOURS_PER_DAY = 24;
const MS_PER_HOUR = 3_600_000;
const DEGREES_PER_HOUR = 15;
const AIRLINE_CODE_LENGTH = 3;
const AIRLINE_CALLSIGN = /^[A-Z]{3}\d/;
const US_AIR_AMBULANCE_CALLSIGN = /^LN\d/;
const ROUTE_DETOUR_RATIO = 1.3;
const ROUTE_DETOUR_SLACK_KM = 200;
const LANDING_SOON_SECONDS = 30 * 60;
const MIN_SPEED_MS = 50;
const METERS_PER_KM = 1000;
const NIGHT_END_HOUR = 5;
const TOP_LIMIT = 10;
export const ABOVE_YOU_RADIUS_KM = 50;
const INCIDENT_CODES = { '7700': 'Emergency', '7600': 'Radio failure', '7500': 'Hijack' };
const SPECIAL_CODES = { '7400': 'Drone lost its control link', '1255': 'Firefighting', '1277': 'Search and rescue' };
const US_AND_CANADA = { minLat: 24, maxLat: 72, minLon: -170, maxLon: -50 };

const toRadians = degrees => degrees * Math.PI / 180;

export function distanceKm(lat1, lon1, lat2, lon2) {
	const dLat = toRadians(lat2 - lat1);
	const dLon = toRadians(lon2 - lon1);
	const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
	return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

export function bearingDeg(lat1, lon1, lat2, lon2) {
	const dLon = toRadians(lon2 - lon1);
	const y = Math.sin(dLon) * Math.cos(toRadians(lat2));
	const x = Math.cos(toRadians(lat1)) * Math.sin(toRadians(lat2)) - Math.sin(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.cos(dLon);
	return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

export function compassPoint(deg) {
	return COMPASS_POINTS[Math.round(deg / DEGREES_PER_COMPASS_POINT) % COMPASS_POINTS.length];
}

export function solarHour(timeMs, lon) {
	const utcHours = (timeMs / MS_PER_HOUR) % HOURS_PER_DAY;
	return ((utcHours + lon / DEGREES_PER_HOUR) % HOURS_PER_DAY + HOURS_PER_DAY) % HOURS_PER_DAY;
}

const airlineCode = callsign => callsign.slice(0, AIRLINE_CODE_LENGTH);

function airport(data, code, extraAirports = {}) {
	const row = data.airports[code] ?? extraAirports[code];
	if (!row) return null;
	const [name, city, country, lat, lon] = row;
	return { code, name, city, country, lat, lon };
}

export function detourKm(from, plane, to) {
	return distanceKm(from.lat, from.lon, plane.lat, plane.lon)
		+ distanceKm(plane.lat, plane.lon, to.lat, to.lon)
		- distanceKm(from.lat, from.lon, to.lat, to.lon);
}

export function cityLabel(place) {
	return `${place.city}, ${place.country}`;
}

export function scheduledRouteCodes(routes, callsign) {
	return routes[airlineCode(callsign)]?.[callsign.slice(AIRLINE_CODE_LENGTH)];
}

export function routeForPlane(plane, data) {
	const codes = scheduledRouteCodes(data.routes, plane.callsign) ?? plane.observedRoute?.codes;
	if (!codes) return null;
	const stops = codes.split('-').map(code => airport(data, code, plane.observedRoute?.airports));
	if (stops.some(stop => !stop)) return null;
	let best = null;
	for (let i = 0; i < stops.length - 1; i++) {
		const leg = { from: stops[i], to: stops[i + 1], detour: detourKm(stops[i], plane, stops[i + 1]) };
		if (!best || leg.detour < best.detour) best = leg;
	}
	if (!best) return null;
	const direct = distanceKm(best.from.lat, best.from.lon, best.to.lat, best.to.lon);
	if (direct + best.detour > ROUTE_DETOUR_RATIO * direct + ROUTE_DETOUR_SLACK_KM) return null;
	return { from: best.from, to: best.to };
}

export function peopleOnPlane(plane, data) {
	const type = PLANE_TYPES[data.planes[plane.id]];
	if (!type || CARGO_AIRLINES.has(airlineCode(plane.callsign))) return 0;
	return type.seats * LOAD_FACTOR;
}

export function buildFlights(planes, data) {
	return planes.map(plane => ({
		...plane,
		people: peopleOnPlane(plane, data),
		typeName: PLANE_TYPES[data.planes[plane.id]]?.name ?? null,
		airline: data.airlines[airlineCode(plane.callsign)] ?? null,
		route: routeForPlane(plane, data),
	}));
}

const sumPeople = flights => flights.reduce((sum, flight) => sum + flight.people, 0);

function groupPeople(flights, placeOf) {
	const totals = new Map();
	for (const flight of flights) {
		if (!flight.people) continue;
		const place = placeOf(flight);
		if (place) totals.set(place, (totals.get(place) ?? 0) + flight.people);
	}
	return [...totals]
		.map(([place, people]) => ({ place, people }))
		.sort((a, b) => b.people - a.people)
		.slice(0, TOP_LIMIT);
}

export const totalPeople = flights => sumPeople(flights);

export const unknownTypeCount = flights => flights.filter(flight => !flight.typeName).length;

export const peopleWithoutRoute = flights => sumPeople(flights.filter(flight => !flight.route));

export const topDestinations = flights => groupPeople(flights, flight => flight.route && cityLabel(flight.route.to));

export const topOrigins = flights => groupPeople(flights, flight => flight.route && cityLabel(flight.route.from));

export function secondsToDestination(flight) {
	if (!flight.route || !(flight.speed >= MIN_SPEED_MS)) return null;
	const { to } = flight.route;
	return distanceKm(flight.lat, flight.lon, to.lat, to.lon) * METERS_PER_KM / flight.speed;
}

export function landingSoon(flights) {
	const soon = flights.filter(flight => {
		const seconds = secondsToDestination(flight);
		return seconds !== null && seconds <= LANDING_SOON_SECONDS;
	});
	return { people: sumPeople(soon), places: groupPeople(soon, flight => cityLabel(flight.route.to)) };
}

export function asleepInTheAir(flights, timeMs) {
	return sumPeople(flights.filter(flight => flight.route && solarHour(timeMs, flight.route.from.lon) < NIGHT_END_HOUR));
}

export function sizeComparison(people, populations) {
	return populations
		.filter(place => place.population < people)
		.reduce((best, place) => (!best || place.population > best.population ? place : best), null);
}

function describeTraveler(flight) {
	return {
		from: cityLabel(flight.route.from),
		to: cityLabel(flight.route.to),
		typeName: flight.typeName,
		secondsLeft: secondsToDestination(flight),
	};
}

export function randomTraveler(flights, random = Math.random) {
	const candidates = flights.filter(flight => flight.people > 0 && secondsToDestination(flight) !== null);
	if (!candidates.length) return null;
	let seat = random() * sumPeople(candidates);
	for (const flight of candidates) {
		seat -= flight.people;
		if (seat < 0) return describeTraveler(flight);
	}
	return describeTraveler(candidates.at(-1));
}

function nearestAirport(data, lat, lon) {
	let nearest = null;
	let nearestKm = Infinity;
	for (const code of Object.keys(data.airports)) {
		const candidate = airport(data, code);
		const km = distanceKm(lat, lon, candidate.lat, candidate.lon);
		if (km < nearestKm) {
			nearest = candidate;
			nearestKm = km;
		}
	}
	return nearest;
}

function flightSummary(flight) {
	return {
		callsign: flight.callsign,
		airline: flight.airline,
		operator: flight.operator ?? null,
		plane: flight.typeName ?? flight.model ?? null,
		isPrivate: !AIRLINE_CALLSIGN.test(flight.callsign),
		isCargo: CARGO_AIRLINES.has(airlineCode(flight.callsign)),
		isAirAmbulance: US_AIR_AMBULANCE_CALLSIGN.test(flight.callsign),
		from: flight.route && cityLabel(flight.route.from),
		to: flight.route && cityLabel(flight.route.to),
	};
}

function codeRows(flights, data, codes) {
	return flights.filter(flight => codes[flight.squawk]).map(flight => ({
		...flightSummary(flight),
		squawk: flight.squawk,
		meaning: codes[flight.squawk],
		near: cityLabel(nearestAirport(data, flight.lat, flight.lon)),
	}));
}

const inUsAndCanada = flight => flight.lat >= US_AND_CANADA.minLat && flight.lat <= US_AND_CANADA.maxLat
	&& flight.lon >= US_AND_CANADA.minLon && flight.lon <= US_AND_CANADA.maxLon;

export const incidents = (flights, data) => codeRows(flights, data, INCIDENT_CODES);

export const specialFlights = (flights, data) => codeRows(flights.filter(flight => inUsAndCanada(flight) && !data.routes[airlineCode(flight.callsign)]), data, SPECIAL_CODES);

export function aboveYou(flights, lat, lon) {
	return flights
		.map(flight => ({ flight, km: distanceKm(lat, lon, flight.lat, flight.lon) }))
		.filter(({ km }) => km <= ABOVE_YOU_RADIUS_KM)
		.sort((a, b) => a.km - b.km)
		.map(({ flight, km }) => ({
			...flightSummary(flight),
			altitudeM: flight.alt,
			direction: compassPoint(bearingDeg(lat, lon, flight.lat, flight.lon)),
			km,
			people: flight.people || null,
		}));
}
