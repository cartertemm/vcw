import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchFlights, trimStates } from '../opensky.js';

const state = overrides => {
	const row = ['a1b2c3', 'UAL1    ', 'United States', 0, 0, -100, 41, 10000, false, 230, 90, 0, null, 11000, '1234', false, 0];
	for (const [index, value] of Object.entries(overrides)) row[index] = value;
	return row;
};

test('trimStates keeps airborne planes with the fields the page needs', () => {
	assert.deepEqual(trimStates({ time: 1765800000, states: [state({})] }), {
		time: 1765800000,
		planes: [{ id: 'a1b2c3', callsign: 'UAL1', lon: -100, lat: 41, alt: 11000, speed: 230, track: 90, squawk: '1234' }],
	});
});

test('trimStates drops planes on the ground or with no position', () => {
	const json = { time: 1, states: [state({ 8: true }), state({ 5: null }), state({ 6: null })] };
	assert.deepEqual(trimStates(json).planes, []);
});

test('trimStates falls back to barometric altitude and an empty callsign', () => {
	const [plane] = trimStates({ time: 1, states: [state({ 1: null, 13: null })] }).planes;
	assert.equal(plane.alt, 10000);
	assert.equal(plane.callsign, '');
});

test('trimStates handles a snapshot with no states', () => {
	assert.deepEqual(trimStates({ time: 1, states: null }), { time: 1, planes: [] });
});

test('fetchFlights asks for the time window and returns the flights', async t => {
	const urls = [];
	t.mock.method(globalThis, 'fetch', async url => {
		urls.push(url);
		return new Response(JSON.stringify([{ callsign: 'SKW1' }]), { status: 200 });
	});
	assert.deepEqual(await fetchFlights({}, 100, 7300), [{ callsign: 'SKW1' }]);
	assert.equal(urls[0], 'https://opensky-network.org/api/flights/all?begin=100&end=7300');
});

test('fetchFlights treats 404 as no flights', async t => {
	t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }));
	assert.deepEqual(await fetchFlights({}, 100, 7300), []);
});

test('fetchFlights throws on other errors', async t => {
	t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 403 }));
	await assert.rejects(fetchFlights({}, 100, 7300), /403/);
});
