import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	addObservedRoutes, chooseLeg, createObservedRouteStore, fetchDayLegs, legsFromFlights, msUntilUtcHour, utcDayStart,
} from '../observed-routes.js';
import { data } from './fixture.js';

const DAY_SECONDS = 86_400;
const HOUR_MS = 3_600_000;
const airports = { ...data.airports, KDEN: ['Denver International Airport', 'Denver', 'United States', 39.8617, -104.6731] };

const flight = (callsign, from, to) => ({ callsign: `${callsign}  `, estDepartureAirport: from, estArrivalAirport: to });

test('legsFromFlights keeps airline flights with two real airports', () => {
	assert.deepEqual(legsFromFlights([
		flight('SKW1', 'KSFO', 'KDEN'),
		flight('SKW1', 'KSFO', 'KDEN'),
		flight('SKW1', 'KDEN', 'KORD'),
		flight('N123AB', 'KSFO', 'KDEN'),
		flight('SKW2', 'KSFO', null),
		flight('SKW3', 'KSFO', 'KSFO'),
		flight('SKW4', 'GB-1363', 'EGPD'),
	]), { SKW1: [['KSFO', 'KDEN'], ['KDEN', 'KORD']] });
});

test('utcDayStart and msUntilUtcHour work in UTC', () => {
	const noon = Date.UTC(2026, 0, 2, 12);
	assert.equal(utcDayStart(noon), Date.UTC(2026, 0, 2) / 1000);
	assert.equal(msUntilUtcHour(noon, 6), 18 * HOUR_MS);
	assert.equal(msUntilUtcHour(Date.UTC(2026, 0, 2, 5), 6), HOUR_MS);
});

test('fetchDayLegs asks for 12 windows of 2 hours that cover the day', async () => {
	const windows = [];
	const legs = await fetchDayLegs(async (begin, end) => {
		windows.push([begin, end]);
		return windows.length === 1 ? [flight('SKW1', 'KSFO', 'KDEN')] : [];
	}, 1000);
	assert.equal(windows.length, 12);
	assert.deepEqual(windows[0], [1000, 1000 + 7200]);
	assert.equal(windows.at(-1)[1], 1000 + DAY_SECONDS);
	assert.deepEqual(legs, { SKW1: [['KSFO', 'KDEN']] });
});

test('chooseLeg picks the leg the plane is on', () => {
	const legs = [['KSFO', 'KDEN'], ['KDEN', 'KORD']];
	assert.deepEqual(chooseLeg({ lat: 41.5, lon: -95, track: 80 }, legs, airports).to, 'KORD');
});

test('chooseLeg uses the heading to tell a flight from its return trip', () => {
	const legs = [['KSFO', 'KDEN'], ['KDEN', 'KSFO']];
	assert.equal(chooseLeg({ lat: 39, lon: -113, track: 75 }, legs, airports).to, 'KDEN');
	assert.equal(chooseLeg({ lat: 39, lon: -113, track: 255 }, legs, airports).to, 'KSFO');
});

test('chooseLeg is null when no leg has known airports', () => {
	assert.equal(chooseLeg({ lat: 0, lon: 0, track: 0 }, [['ZZZZ', 'YYYY']], airports), null);
});

test('addObservedRoutes attaches a route only when the schedule has none', () => {
	const legs = { SKW1: [['KSFO', 'KDEN']], UAL1: [['KSFO', 'KDEN']] };
	const snapshot = { time: 1, planes: [
		{ callsign: 'SKW1', lat: 39, lon: -113, track: 75 },
		{ callsign: 'UAL1', lat: 39, lon: -113, track: 75 },
		{ callsign: 'XYZ9', lat: 39, lon: -113, track: 75 },
	] };
	const [skywest, united, unknown] = addObservedRoutes(snapshot, legs, airports, data.routes).planes;
	assert.deepEqual(skywest.observedRoute, { codes: 'KSFO-KDEN', airports: { KSFO: airports.KSFO, KDEN: airports.KDEN } });
	assert.equal(united.observedRoute, undefined);
	assert.equal(unknown.observedRoute, undefined);
});

test('the store fetches yesterday when the cache is missing, then reuses the cache file', async () => {
	const dir = await mkdtemp(join(tmpdir(), 'observed-routes-'));
	try {
		const cacheFile = join(dir, 'cache', 'observed-routes.json');
		const now = () => Date.UTC(2026, 0, 2, 12);
		let calls = 0;
		const fetchFlights = async () => {
			calls++;
			return [flight('SKW1', 'KSFO', 'KDEN')];
		};
		const store = createObservedRouteStore({ fetchFlights, cacheFile, now });
		await store.load();
		await store.refreshIfStale();
		assert.equal(calls, 12);
		assert.deepEqual(store.legs(), { SKW1: [['KSFO', 'KDEN']] });
		assert.equal(JSON.parse(await readFile(cacheFile, 'utf8')).dayStart, Date.UTC(2026, 0, 1) / 1000);
		const restarted = createObservedRouteStore({ fetchFlights, cacheFile, now });
		await restarted.load();
		await restarted.refreshIfStale();
		assert.equal(calls, 12);
		assert.deepEqual(restarted.legs(), { SKW1: [['KSFO', 'KDEN']] });
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('the store keeps its old routes when a fetch fails', async () => {
	const dir = await mkdtemp(join(tmpdir(), 'observed-routes-'));
	try {
		const store = createObservedRouteStore({
			fetchFlights: async () => { throw new Error('OpenSky is down'); },
			cacheFile: join(dir, 'observed-routes.json'),
			now: () => Date.UTC(2026, 0, 2, 12),
			logError: () => {},
		});
		await store.load();
		await store.refreshIfStale();
		assert.deepEqual(store.legs(), {});
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});
