import { addModels, loadAircraftModels } from './aircraft-models.js';
import { createAppServer } from './app-server.js';
import { fetchSnapshot } from './opensky.js';
import { createPlaneCache } from './plane-cache.js';

const HOST = '127.0.0.1';
const DEFAULT_PORT = 8126;
const REFRESH_MS = 90_000;
const PORT = Number(process.env.PORT) || DEFAULT_PORT;

const models = await loadAircraftModels().catch(error => {
	console.error(error);
	return new Map();
});
const planeCache = createPlaneCache(async () => addModels(await fetchSnapshot(process.env), models), REFRESH_MS);
createAppServer(planeCache).listen(PORT, HOST, () => console.log(`Serving on http://localhost:${PORT}`));
