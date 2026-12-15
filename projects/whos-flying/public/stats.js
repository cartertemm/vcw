import { CARGO_AIRLINES, LOAD_FACTOR, PLANE_TYPES } from './seats.js';

const EARTH_RADIUS_KM = 6371;
const COMPASS_POINTS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const DEGREES_PER_COMPASS_POINT = 45;
const HOURS_PER_DAY = 24;
const MS_PER_HOUR = 3_600_000;
const DEGREES_PER_HOUR = 15;
const AIRLINE_CODE_LENGTH = 3;
const ROUTE_DETOUR_RATIO = 1.3;
const ROUTE_DETOUR_SLACK_KM = 200;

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

function airport(data, code) {
	const row = data.airports[code];
	if (!row) return null;
	const [name, city, country, lat, lon] = row;
	return { code, name, city, country, lat, lon };
}

function detourKm(from, plane, to) {
	return distanceKm(from.lat, from.lon, plane.lat, plane.lon)
		+ distanceKm(plane.lat, plane.lon, to.lat, to.lon)
		- distanceKm(from.lat, from.lon, to.lat, to.lon);
}

export function cityLabel(place) {
	return `${place.city}, ${place.country}`;
}

export function routeForPlane(plane, data) {
	const codes = data.routes[airlineCode(plane.callsign)]?.[plane.callsign.slice(AIRLINE_CODE_LENGTH)];
	if (!codes) return null;
	const stops = codes.split('-').map(code => airport(data, code));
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
