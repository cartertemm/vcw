import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlaneCache } from '../plane-cache.js';

const REFRESH_MS = 90_000;

function fakeClock() {
	const clock = { time: 0, now: () => clock.time };
	return clock;
}

function countingFetch(results) {
	const fetcher = async () => {
		const result = results[Math.min(fetcher.calls, results.length - 1)];
		fetcher.calls++;
		if (result instanceof Error) throw result;
		return result;
	};
	fetcher.calls = 0;
	return fetcher;
}

test('get fetches once and reuses the snapshot inside the refresh window', async () => {
	const clock = fakeClock();
	const fetcher = countingFetch([{ time: 1, planes: [] }]);
	const cache = createPlaneCache(fetcher, REFRESH_MS, clock.now);
	assert.equal(await cache.get(), '{"time":1,"planes":[]}');
	clock.time = REFRESH_MS - 1;
	await cache.get();
	assert.equal(fetcher.calls, 1);
});

test('requests that arrive together share one fetch', async () => {
	const fetcher = countingFetch([{ time: 1, planes: [] }]);
	const cache = createPlaneCache(fetcher, REFRESH_MS, fakeClock().now);
	await Promise.all([cache.get(), cache.get(), cache.get()]);
	assert.equal(fetcher.calls, 1);
});

test('get fetches again after the refresh window', async () => {
	const clock = fakeClock();
	const fetcher = countingFetch([{ time: 1, planes: [] }, { time: 2, planes: [] }]);
	const cache = createPlaneCache(fetcher, REFRESH_MS, clock.now);
	await cache.get();
	clock.time = REFRESH_MS;
	assert.equal(await cache.get(), '{"time":2,"planes":[]}');
});

test('a failed fetch keeps the last good snapshot', async () => {
	const clock = fakeClock();
	const fetcher = countingFetch([{ time: 1, planes: [] }, new Error('OpenSky is down')]);
	const cache = createPlaneCache(fetcher, REFRESH_MS, clock.now, () => {});
	await cache.get();
	clock.time = REFRESH_MS;
	assert.equal(await cache.get(), '{"time":1,"planes":[]}');
});

test('get returns null when no fetch has worked yet', async () => {
	const fetcher = countingFetch([new Error('OpenSky is down')]);
	const cache = createPlaneCache(fetcher, REFRESH_MS, fakeClock().now, () => {});
	assert.equal(await cache.get(), null);
});
