import {
	ABOVE_YOU_RADIUS_KM, aboveYou, asleepInTheAir, buildFlights, incidents, landingSoon, peopleWithoutRoute,
	randomTraveler, sizeComparison, specialFlights, topDestinations, topOrigins, totalPeople, unknownTypeCount,
} from './stats.js';

const REFRESH_MS = 90_000;
const STALE_MS = 5 * 60_000;
const MS_PER_MINUTE = 60_000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const MS_PER_SECOND = 1000;
const PEOPLE_ROUNDING = 100;
const FEET_PER_METER = 3.28084;
const DATA_FILES = ['routes', 'airports', 'airlines', 'planes', 'populations'];
const UNAVAILABLE_MESSAGE = 'Flight data is not available right now. The page will try again.';
const UNKNOWN = 'Unknown';
const PRIVATE = 'Private';
const NOT_PUBLISHED = 'Not published';
const CARGO = 'Cargo';
const AIR_AMBULANCE = 'Air ambulance';
const NOT_COUNTED = 'Not counted';
const CODE_HEADERS = ['Flight', 'Operator', 'Plane', 'Code', 'Meaning', 'From', 'To', 'Near'];
const PAGE_SIZE = 10;
const PLACE_CAPTIONS = {
	destinations: 'Cities with the most people flying toward them',
	origins: 'Cities with the most people flying away from them',
	landing: 'Cities where the most people land soon',
};
const ABOVE_HEADERS = ['Flight', 'Operator', 'Plane', 'From', 'To', 'Height', 'Direction', 'Distance', 'People'];

const element = id => document.getElementById(id);

let data = null;
let flights = [];
let snapshotTime = 0;
let lastFetch = 0;
let paused = false;
const placeLists = { destinations: [], origins: [], landing: [] };
const placeLimits = { destinations: PAGE_SIZE, origins: PAGE_SIZE, landing: PAGE_SIZE };
let userPosition = null;

const formatNumber = value => Math.round(value).toLocaleString();
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const withArticle = name => `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`;
const orUnknown = value => value || UNKNOWN;
function operatorCell(row) {
	const name = row.airline || row.operator;
	if (row.isAirAmbulance) return name ? `${name} (${AIR_AMBULANCE.toLowerCase()})` : AIR_AMBULANCE;
	return name || (row.isPrivate ? PRIVATE : UNKNOWN);
}
const placeCell = (row, place) => place || (row.isPrivate ? NOT_PUBLISHED : UNKNOWN);
const peopleCell = row => (row.people ? formatNumber(row.people) : row.isCargo ? CARGO : NOT_COUNTED);

function formatDuration(seconds) {
	const totalMinutes = Math.round(seconds / SECONDS_PER_MINUTE);
	const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
	const minutes = totalMinutes % MINUTES_PER_HOUR;
	const parts = [];
	if (hours) parts.push(plural(hours, 'hour'));
	if (minutes || !hours) parts.push(plural(minutes, 'minute'));
	return parts.join(' ');
}

function formatAltitude(meters) {
	if (meters === null || meters === undefined) return UNKNOWN;
	return `${formatNumber(meters * FEET_PER_METER)} ft (${formatNumber(meters)} m)`;
}

function renderTable(containerId, caption, headers, rows) {
	const container = element(containerId);
	if (!rows.length) {
		const empty = document.createElement('p');
		empty.textContent = 'None right now.';
		container.replaceChildren(empty);
		return;
	}
	const table = document.createElement('table');
	table.createCaption().textContent = caption;
	const headRow = table.createTHead().insertRow();
	for (const header of headers) {
		const cell = document.createElement('th');
		cell.scope = 'col';
		cell.textContent = header;
		headRow.append(cell);
	}
	const body = table.createTBody();
	for (const row of rows) {
		const tableRow = body.insertRow();
		for (const value of row) tableRow.insertCell().textContent = value;
	}
	container.replaceChildren(table);
}

function renderPlaceTable(id) {
	const places = placeLists[id];
	const shown = places.slice(0, placeLimits[id]);
	const caption = `${PLACE_CAPTIONS[id]}, ${shown.length} of ${places.length}`;
	renderTable(id, caption, ['Rank', 'City', 'People'], shown.map((place, i) => [i + 1, place.place, formatNumber(place.people)]));
	element(`${id}-more`).hidden = shown.length >= places.length;
}

function loadMorePlaces(id) {
	const firstNewRow = placeLimits[id];
	placeLimits[id] += PAGE_SIZE;
	renderPlaceTable(id);
	const row = element(id).querySelectorAll('tbody tr')[firstNewRow];
	row.tabIndex = -1;
	row.focus();
}

function renderCodeTable(containerId, caption, rows) {
	renderTable(containerId, caption, CODE_HEADERS, rows.map(row => [
		orUnknown(row.callsign), operatorCell(row), orUnknown(row.plane), row.squawk, row.meaning, placeCell(row, row.from), placeCell(row, row.to), row.near,
	]));
}

function renderAbove() {
	const rows = aboveYou(flights, userPosition.lat, userPosition.lon);
	renderTable('above', `${plural(rows.length, 'plane')} within ${ABOVE_YOU_RADIUS_KM} km of you`, ABOVE_HEADERS, rows.map(row => [
		orUnknown(row.callsign),
		operatorCell(row),
		orUnknown(row.plane),
		placeCell(row, row.from),
		placeCell(row, row.to),
		formatAltitude(row.altitudeM),
		row.direction,
		`${row.km.toFixed(1)} km`,
		peopleCell(row),
	]));
	return rows.length;
}

const formatTime = timeMs => new Date(timeMs).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function renderStatus() {
	if (!snapshotTime) return;
	const age = Date.now() - snapshotTime;
	if (paused) element('status').textContent = `Updates paused. Showing data from ${formatTime(snapshotTime)}.`;
	else if (age > STALE_MS) element('status').textContent = `Data is ${plural(Math.round(age / MS_PER_MINUTE), 'minute')} old.`;
	else element('status').textContent = `Updated at ${formatTime(snapshotTime)}.`;
}

function togglePause() {
	paused = !paused;
	element('pause-button').setAttribute('aria-pressed', String(paused));
	renderStatus();
	if (!paused && Date.now() - lastFetch >= REFRESH_MS) refresh();
}

function render() {
	const people = totalPeople(flights);
	element('total').textContent = `About ${formatNumber(Math.round(people / PEOPLE_ROUNDING) * PEOPLE_ROUNDING)} people are in the air right now.`;
	const place = sizeComparison(people, data.populations);
	element('comparison').textContent = place ? `More people are in the air than live in ${place.name}.` : '';
	element('coverage').textContent = `This counts airliners only. ${formatNumber(unknownTypeCount(flights))} planes of unknown type, mostly small private planes, are not counted.`;
	element('route-coverage').textContent = `${formatNumber(peopleWithoutRoute(flights))} people are on flights with an unknown route. They are left out of the city lists.`;
	placeLists.destinations = topDestinations(flights);
	placeLists.origins = topOrigins(flights);
	const soon = landingSoon(flights);
	element('landing-total').textContent = `${formatNumber(soon.people)} people will land in the next 30 minutes.`;
	placeLists.landing = soon.places;
	for (const id of Object.keys(placeLists)) renderPlaceTable(id);
	element('asleep').textContent = `${formatNumber(asleepInTheAir(flights, snapshotTime))} people are flying from places where it is now between midnight and 5 AM.`;
	renderCodeTable('incidents', 'Planes sending an emergency code', incidents(flights, data));
	renderCodeTable('special', 'Special flights over the US and Canada', specialFlights(flights, data));
	if (userPosition) renderAbove();
	for (const button of document.querySelectorAll('button')) button.disabled = false;
}

async function refresh() {
	lastFetch = Date.now();
	try {
		const response = await fetch('api/planes');
		if (!response.ok) throw new Error(`api/planes returned ${response.status}`);
		const snapshot = await response.json();
		flights = buildFlights(snapshot.planes, data);
		snapshotTime = snapshot.time * MS_PER_SECOND;
		render();
	} catch (error) {
		console.error(error);
		if (!flights.length) element('status').textContent = UNAVAILABLE_MESSAGE;
	}
	renderStatus();
}

async function loadData() {
	const entries = await Promise.all(DATA_FILES.map(async name => {
		const path = `data/${name}.json`;
		try {
			const response = await fetch(path);
			if (!response.ok) throw new Error(response.status);
			return [name, await response.json()];
		} catch {
			throw new Error(`Could not load ${path}.`);
		}
	}));
	return Object.fromEntries(entries);
}

function showTraveler() {
	const traveler = randomTraveler(flights);
	element('traveler').textContent = traveler
		? `Someone is flying from ${traveler.from} to ${traveler.to} on ${withArticle(traveler.typeName)}, with about ${formatDuration(traveler.secondsLeft)} left.`
		: 'No traveler with a known route is in the air right now.';
}

function showAbove() {
	navigator.geolocation.getCurrentPosition(position => {
		userPosition = { lat: position.coords.latitude, lon: position.coords.longitude };
		const count = renderAbove();
		element('above-message').textContent = `Found ${plural(count, 'plane')} above you. The list updates every 90 seconds.`;
	}, () => {
		element('above-message').textContent = 'This feature needs your location, and your browser did not share it.';
	});
}

async function start() {
	try {
		data = await loadData();
	} catch (error) {
		element('status').textContent = error.message;
		return;
	}
	element('traveler-button').addEventListener('click', showTraveler);
	element('above-button').addEventListener('click', showAbove);
	element('pause-button').addEventListener('click', togglePause);
	for (const id of Object.keys(placeLists)) element(`${id}-more`).addEventListener('click', () => loadMorePlaces(id));
	await refresh();
	setInterval(() => {
		if (!paused && document.visibilityState === 'visible') refresh();
	}, REFRESH_MS);
	document.addEventListener('visibilitychange', () => {
		if (!paused && document.visibilityState === 'visible' && Date.now() - lastFetch >= REFRESH_MS) refresh();
	});
}

start();
