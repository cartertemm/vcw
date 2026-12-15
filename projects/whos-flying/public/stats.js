const EARTH_RADIUS_KM = 6371;
const COMPASS_POINTS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const DEGREES_PER_COMPASS_POINT = 45;
const HOURS_PER_DAY = 24;
const MS_PER_HOUR = 3_600_000;
const DEGREES_PER_HOUR = 15;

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
