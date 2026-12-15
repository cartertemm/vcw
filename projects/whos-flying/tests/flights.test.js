import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFlights, cityLabel, peopleOnPlane, routeForPlane, scheduledRouteCodes } from '../public/stats.js';
import { data, plane } from './fixture.js';

test('peopleOnPlane is seats times the load factor', () => {
	assert.equal(peopleOnPlane(plane(), data), 136);
	assert.equal(peopleOnPlane(plane({ id: 'aaa002' }), data), 288);
});

test('peopleOnPlane is zero for an unknown type', () => {
	assert.equal(peopleOnPlane(plane({ id: 'zzz999' }), data), 0);
});

test('peopleOnPlane is zero for a cargo airline', () => {
	assert.equal(peopleOnPlane(plane({ id: 'aaa003', callsign: 'FDX9' }), data), 0);
});

test('routeForPlane finds a direct route', () => {
	const route = routeForPlane(plane(), data);
	assert.equal(route.from.code, 'KSFO');
	assert.equal(route.to.code, 'KJFK');
	assert.equal(route.to.city, 'New York');
});

test('routeForPlane picks the leg the plane is on', () => {
	assert.equal(routeForPlane(plane({ callsign: 'UAL2' }), data).to.code, 'KORD');
	assert.equal(routeForPlane(plane({ callsign: 'UAL2', lat: 41.5, lon: -80 }), data).from.code, 'KORD');
});

test('routeForPlane rejects a route the plane is far away from', () => {
	assert.equal(routeForPlane(plane({ lat: 51, lon: 0 }), data), null);
});

test('routeForPlane is null for an unknown or empty callsign', () => {
	assert.equal(routeForPlane(plane({ callsign: 'XYZ9' }), data), null);
	assert.equal(routeForPlane(plane({ callsign: '' }), data), null);
});

test('buildFlights adds people, type, airline, and route', () => {
	const [flight] = buildFlights([plane()], data);
	assert.equal(flight.people, 136);
	assert.equal(flight.typeName, 'Boeing 737-800');
	assert.equal(flight.airline, 'United Airlines');
	assert.equal(flight.route.from.code, 'KSFO');
	assert.equal(flight.callsign, 'UAL1');
});

test('buildFlights leaves unknown fields as null', () => {
	const [flight] = buildFlights([plane({ id: 'zzz999', callsign: 'N123AB' })], data);
	assert.equal(flight.people, 0);
	assert.equal(flight.typeName, null);
	assert.equal(flight.airline, null);
	assert.equal(flight.route, null);
});

test('cityLabel joins city and country', () => {
	assert.equal(cityLabel(routeForPlane(plane(), data).to), 'New York, United States');
});

const observed = {
	codes: 'KSFO-EGLL',
	airports: { EGLL: ['London Heathrow Airport', 'London', 'United Kingdom', 51.4706, -0.4619] },
};

test('routeForPlane uses a route the server attached when the schedule has none', () => {
	const route = routeForPlane(plane({ callsign: 'XYZ9', lat: 60, lon: -95, observedRoute: observed }), data);
	assert.equal(route.from.code, 'KSFO');
	assert.equal(route.to.city, 'London');
});

test('routeForPlane still sanity checks an attached route', () => {
	assert.equal(routeForPlane(plane({ callsign: 'XYZ9', lat: -30, lon: 150, observedRoute: observed }), data), null);
});

test('routeForPlane prefers the schedule over an attached route', () => {
	assert.equal(routeForPlane(plane({ observedRoute: observed }), data).to.code, 'KJFK');
});

test('scheduledRouteCodes looks up a callsign in the schedule data', () => {
	assert.equal(scheduledRouteCodes(data.routes, 'UAL1'), 'KSFO-KJFK');
	assert.equal(scheduledRouteCodes(data.routes, 'XYZ9'), undefined);
});
