import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	asleepInTheAir, buildFlights, landingSoon, peopleWithoutRoute, secondsToDestination,
	sizeComparison, topDestinations, topOrigins, totalPeople, unknownTypeCount,
} from '../public/stats.js';
import { data, plane } from './fixture.js';

const nearNewYork = { id: 'aaa002', lat: 40.64, lon: -74.96 };

const flights = buildFlights([
	plane(),
	plane(nearNewYork),
	plane({ callsign: 'UAL2' }),
	plane({ id: 'aaa002', callsign: 'XYZ9' }),
	plane({ id: 'zzz999', callsign: 'N123AB' }),
], data);

test('totalPeople adds people on every plane', () => {
	assert.equal(totalPeople(flights), 136 + 288 + 136 + 288);
});

test('unknownTypeCount counts planes with no known type', () => {
	assert.equal(unknownTypeCount(flights), 1);
});

test('peopleWithoutRoute adds people on planes with no route', () => {
	assert.equal(peopleWithoutRoute(flights), 288);
});

test('topDestinations groups people by destination city, biggest first', () => {
	assert.deepEqual(topDestinations(flights), [
		{ place: 'New York, United States', people: 424 },
		{ place: 'Chicago, United States', people: 136 },
	]);
});

test('topOrigins groups people by origin city', () => {
	assert.deepEqual(topOrigins(flights), [{ place: 'San Francisco, United States', people: 560 }]);
});

test('topDestinations returns every city, biggest first', () => {
	const many = Array.from({ length: 12 }, (_, i) => ({ people: i + 1, route: { to: { city: `City ${i}`, country: 'X' } } }));
	const places = topDestinations(many);
	assert.equal(places.length, 12);
	assert.equal(places[0].place, 'City 11, X');
});

test('secondsToDestination is distance over speed', () => {
	const [flight] = buildFlights([plane(nearNewYork)], data);
	const seconds = secondsToDestination(flight);
	assert.ok(seconds > 400 && seconds < 470, `got ${seconds}`);
});

test('secondsToDestination is null for slow planes and unknown routes', () => {
	const [slow, noRoute] = buildFlights([plane({ ...nearNewYork, speed: 40 }), plane({ callsign: 'XYZ9' })], data);
	assert.equal(secondsToDestination(slow), null);
	assert.equal(secondsToDestination(noRoute), null);
});

test('landingSoon counts people within 30 minutes of landing', () => {
	assert.deepEqual(landingSoon(flights), {
		people: 288,
		places: [{ place: 'New York, United States', people: 288 }],
	});
});

test('asleepInTheAir counts flights from places where it is now night', () => {
	const sanFranciscoNight = Date.UTC(2026, 0, 1, 10);
	const sanFranciscoNoon = Date.UTC(2026, 0, 1, 20);
	assert.equal(asleepInTheAir(flights, sanFranciscoNight), 136 + 288 + 136);
	assert.equal(asleepInTheAir(flights, sanFranciscoNoon), 0);
});

test('sizeComparison picks the biggest place still below the people count', () => {
	assert.equal(sizeComparison(650_000, data.populations).name, 'Midstate');
	assert.equal(sizeComparison(1_000_000, data.populations).name, 'Big City, Somewhere');
	assert.equal(sizeComparison(400_000, data.populations), null);
});
