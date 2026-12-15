import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aboveYou, buildFlights, incidents, randomTraveler, specialFlights } from '../public/stats.js';
import { data, plane } from './fixture.js';

const travelers = buildFlights([
	plane(),
	plane({ id: 'aaa002', lat: 40.64, lon: -74.96 }),
	plane({ id: 'zzz999', callsign: 'N123AB' }),
], data);

test('randomTraveler picks a seat at random, weighted by people', () => {
	const first = randomTraveler(travelers, () => 0);
	assert.equal(first.from, 'San Francisco, United States');
	assert.equal(first.to, 'New York, United States');
	assert.equal(first.typeName, 'Boeing 737-800');
	assert.equal(randomTraveler(travelers, () => 0.4).typeName, 'Boeing 777-300ER');
	assert.equal(randomTraveler(travelers, () => 0.999).typeName, 'Boeing 777-300ER');
});

test('randomTraveler gives time left in seconds', () => {
	const { secondsLeft } = randomTraveler(travelers, () => 0.999);
	assert.ok(secondsLeft > 400 && secondsLeft < 470, `got ${secondsLeft}`);
});

test('randomTraveler is null when nobody has a known route', () => {
	assert.equal(randomTraveler(buildFlights([plane({ callsign: 'XYZ9' })], data)), null);
});

test('incidents lists planes with emergency codes and the nearest airport', () => {
	const flights = buildFlights([plane({ squawk: '7700', lat: 42.1, lon: -87.8 }), plane()], data);
	assert.deepEqual(incidents(flights, data), [{
		callsign: 'UAL1',
		airline: 'United Airlines',
		operator: null,
		plane: 'Boeing 737-800',
		isPrivate: false,
		isCargo: false,
		isAirAmbulance: false,
		squawk: '7700',
		meaning: 'Emergency',
		from: 'San Francisco, United States',
		to: 'New York, United States',
		near: 'Chicago, United States',
	}]);
});

test('incidents includes radio failure and hijack codes', () => {
	const flights = buildFlights([plane({ squawk: '7600' }), plane({ squawk: '7500' })], data);
	assert.deepEqual(incidents(flights, data).map(row => row.meaning), ['Radio failure', 'Hijack']);
});

test('specialFlights only counts special codes inside the US and Canada box', () => {
	const flights = buildFlights([
		plane({ callsign: 'N1', squawk: '1255', lat: 34, lon: -118 }),
		plane({ callsign: 'G1', squawk: '1255', lat: 51.5, lon: -0.5 }),
		plane({ callsign: 'N2', squawk: '7700', lat: 34, lon: -118 }),
	], data);
	const rows = specialFlights(flights, data);
	assert.equal(rows.length, 1);
	assert.equal(rows[0].callsign, 'N1');
	assert.equal(rows[0].meaning, 'Firefighting');
	assert.equal(rows[0].near, 'San Francisco, United States');
	assert.equal(rows[0].from, null);
	assert.equal(rows[0].isPrivate, true);
});

test('specialFlights leaves out flights from airlines with scheduled routes', () => {
	const flights = buildFlights([plane({ callsign: 'UAL1', squawk: '1277', lat: 41, lon: -100 })], data);
	assert.deepEqual(specialFlights(flights, data), []);
});

test('specialFlights keeps named operators that fly no scheduled routes', () => {
	const flights = buildFlights([plane({ callsign: 'CFR603', squawk: '1255', lat: 34, lon: -118 })], data);
	const [row] = specialFlights(flights, data);
	assert.equal(row.airline, 'Cal Fire');
	assert.equal(row.meaning, 'Firefighting');
});

test('aboveYou lists planes within 50 km, closest first', () => {
	const flights = buildFlights([
		plane({ lat: 40.9, lon: -74.0 }),
		plane({ id: 'aaa002', lat: 40.75, lon: -74.0 }),
		plane(),
	], data);
	const rows = aboveYou(flights, 40.7, -74.0);
	assert.equal(rows.length, 2);
	assert.equal(rows[0].people, 288);
	assert.equal(rows[1].direction, 'north');
	assert.ok(rows[1].km > 21 && rows[1].km < 23, `got ${rows[1].km}`);
	assert.equal(rows[1].altitudeM, 11000);
});

test('aboveYou gives null people for unknown planes', () => {
	const flights = buildFlights([plane({ id: 'zzz999', lat: 40.71, lon: -74.0 })], data);
	assert.equal(aboveYou(flights, 40.7, -74.0)[0].people, null);
});

test('rows name the plane model when the plane is not an airliner', () => {
	const flights = buildFlights([plane({ id: 'zzz999', callsign: 'N123AB', model: 'Cessna 172 Skyhawk', lat: 40.71, lon: -74.0 })], data);
	const [row] = aboveYou(flights, 40.7, -74.0);
	assert.equal(row.plane, 'Cessna 172 Skyhawk');
	assert.equal(row.isPrivate, true);
});

test('rows carry the operator company', () => {
	const flights = buildFlights([plane({ id: 'zzz999', callsign: 'N123AB', operator: 'Acme Aviation LLC', lat: 40.71, lon: -74.0 })], data);
	assert.equal(aboveYou(flights, 40.7, -74.0)[0].operator, 'Acme Aviation LLC');
});

test('rows prefer the airliner name over the model', () => {
	const flights = buildFlights([plane({ model: 'Boeing 737-824', lat: 40.71, lon: -74.0 })], data);
	assert.equal(aboveYou(flights, 40.7, -74.0)[0].plane, 'Boeing 737-800');
});

test('rows mark cargo airlines', () => {
	const flights = buildFlights([plane({ id: 'aaa003', callsign: 'FDX9', lat: 40.71, lon: -74.0 })], data);
	const [row] = aboveYou(flights, 40.7, -74.0);
	assert.equal(row.isCargo, true);
	assert.equal(row.people, null);
});

test('rows mark US air ambulance flights from the L prefix', () => {
	const flights = buildFlights([
		plane({ id: 'zzz999', callsign: 'LN917TL', lat: 40.71, lon: -74.0 }),
		plane({ id: 'zzz998', callsign: 'N917TL', lat: 40.72, lon: -74.0 }),
	], data);
	const [ambulance, normal] = aboveYou(flights, 40.7, -74.0);
	assert.equal(ambulance.isAirAmbulance, true);
	assert.equal(ambulance.isPrivate, true);
	assert.equal(normal.isAirAmbulance, false);
});
