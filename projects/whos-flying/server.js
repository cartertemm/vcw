import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addPlaneDetails, loadAircraftDetails } from './aircraft-models.js';
import { createAppServer } from './app-server.js';
import { addObservedRoutes, createObservedRouteStore, msUntilUtcHour } from './observed-routes.js';
import { fetchFlights, fetchSnapshot } from './opensky.js';
import { createPlaneCache } from './plane-cache.js';

const HOST = '127.0.0.1';
const DEFAULT_PORT = 8126;
const REFRESH_MS = 90_000;
const OBSERVED_ROUTES_HOUR_UTC = 6;
const PORT = Number(process.env.PORT) || DEFAULT_PORT;
const CACHE_DIR = process.env.DATA_DIR || fileURLToPath(new URL('./cache/', import.meta.url));
const CACHE_FILE = join(CACHE_DIR, 'observed-routes.json');

const readJson = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));

const [routes, allAirports, planeDetails] = await Promise.all([
	readJson('./public/data/routes.json'),
	readJson('./data/all-airports.json'),
	loadAircraftDetails().catch(error => {
		console.error(error);
		return new Map();
	}),
]);

const observedRoutes = createObservedRouteStore({
	fetchFlights: (begin, end) => fetchFlights(process.env, begin, end),
	cacheFile: CACHE_FILE,
});
await observedRoutes.load();

function scheduleObservedRoutes() {
	setTimeout(async () => {
		await observedRoutes.refreshIfStale();
		scheduleObservedRoutes();
	}, msUntilUtcHour(Date.now(), OBSERVED_ROUTES_HOUR_UTC));
}

if (process.env.OPENSKY_CLIENT_ID) {
	observedRoutes.refreshIfStale();
	scheduleObservedRoutes();
} else {
	console.log('No OpenSky account is set, so routes from yesterday\'s flights are off.');
}

const planeCache = createPlaneCache(async () => {
	const snapshot = addPlaneDetails(await fetchSnapshot(process.env), planeDetails);
	return addObservedRoutes(snapshot, observedRoutes.legs(), allAirports, routes);
}, REFRESH_MS);
createAppServer(planeCache).listen(PORT, HOST, () => console.log(`Serving on http://localhost:${PORT}`));
