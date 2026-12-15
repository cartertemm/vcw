import { createAppServer } from './app-server.js';
import { fetchSnapshot } from './opensky.js';
import { createPlaneCache } from './plane-cache.js';

const HOST = '127.0.0.1';
const DEFAULT_PORT = 8126;
const REFRESH_MS = 90_000;
const PORT = Number(process.env.PORT) || DEFAULT_PORT;

const planeCache = createPlaneCache(() => fetchSnapshot(process.env), REFRESH_MS);
createAppServer(planeCache).listen(PORT, HOST, () => console.log(`Serving on http://localhost:${PORT}`));
