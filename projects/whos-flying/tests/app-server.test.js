import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer } from '../app-server.js';

const SNAPSHOT = '{"time":1,"planes":[]}';
const planeCache = { body: SNAPSHOT, async get() { return this.body; } };

let server;
let base;

before(async () => {
	server = createAppServer(planeCache);
	await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
	base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
	server.closeAllConnections();
	server.close();
});

test('serves the page at /', async () => {
	const response = await fetch(`${base}/`);
	assert.equal(response.status, 200);
	assert.match(response.headers.get('content-type'), /text\/html/);
	assert.match(await response.text(), /Who's Flying\?/);
});

test('serves data files', async () => {
	const response = await fetch(`${base}/data/populations.json`);
	assert.equal(response.status, 200);
	assert.ok(Array.isArray(await response.json()));
});

test('compresses files when the browser accepts gzip', async () => {
	const response = await fetch(`${base}/app.js`, { headers: { 'Accept-Encoding': 'gzip' } });
	assert.equal(response.headers.get('content-encoding'), 'gzip');
});

test('serves the plane snapshot', async () => {
	const response = await fetch(`${base}/api/planes`);
	assert.equal(response.status, 200);
	assert.deepEqual(await response.json(), { time: 1, planes: [] });
});

test('returns 503 when there is no snapshot', async () => {
	planeCache.body = null;
	try {
		const response = await fetch(`${base}/api/planes`);
		assert.equal(response.status, 503);
	} finally {
		planeCache.body = SNAPSHOT;
	}
});

test('returns 404 for missing files', async () => {
	assert.equal((await fetch(`${base}/missing.html`)).status, 404);
});

test('does not serve files outside public', async () => {
	assert.equal((await fetch(`${base}/..%2fpackage.json`)).status, 404);
	assert.equal((await fetch(`${base}/%2e%2e%2fopensky.js`)).status, 404);
});
