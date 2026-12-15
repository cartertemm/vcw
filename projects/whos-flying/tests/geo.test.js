import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bearingDeg, compassPoint, distanceKm, solarHour } from '../public/stats.js';

test('distanceKm gives the great circle distance from San Francisco to New York', () => {
	const km = distanceKm(37.619, -122.375, 40.6398, -73.7789);
	assert.ok(km > 4100 && km < 4200, `got ${km}`);
});

test('distanceKm is zero for the same point', () => {
	assert.equal(distanceKm(10, 20, 10, 20), 0);
});

test('bearingDeg points north and east', () => {
	assert.ok(Math.abs(bearingDeg(40, -74, 41, -74)) < 0.01);
	assert.ok(Math.abs(bearingDeg(0, 0, 0, 1) - 90) < 0.01);
});

test('compassPoint names the nearest of 8 directions', () => {
	assert.equal(compassPoint(0), 'north');
	assert.equal(compassPoint(44), 'northeast');
	assert.equal(compassPoint(180), 'south');
	assert.equal(compassPoint(270), 'west');
	assert.equal(compassPoint(350), 'north');
});

test('solarHour shifts UTC by longitude and wraps to 0 to 24', () => {
	assert.equal(solarHour(Date.UTC(2026, 0, 1, 3), -120), 19);
	assert.equal(solarHour(Date.UTC(2026, 0, 1, 22), 30), 0);
	assert.equal(solarHour(Date.UTC(2026, 0, 1, 12), 0), 12);
});
