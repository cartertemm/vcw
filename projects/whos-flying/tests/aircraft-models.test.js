import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { addModels, formatModel, parseAircraftDb } from '../aircraft-models.js';

test('formatModel turns all-caps maker names into title case', () => {
	assert.equal(formatModel('CESSNA 172 Skyhawk'), 'Cessna 172 Skyhawk');
	assert.equal(formatModel('BOMBARDIER BD-700 Global 7000/7500'), 'Bombardier BD-700 Global 7000/7500');
	assert.equal(formatModel('ATR 72-600'), 'ATR 72-600');
});

test('parseAircraftDb maps lowercase icao24 to a formatted model', () => {
	const csv = 'A1B2C3;N123AB;C172;00;CESSNA 172 Skyhawk;;;\n000001;;;10;;;Miscode;\n';
	const models = parseAircraftDb(gzipSync(csv));
	assert.equal(models.get('a1b2c3'), 'Cessna 172 Skyhawk');
	assert.equal(models.has('000001'), false);
});

test('addModels adds a model to each plane, or null', () => {
	const models = new Map([['a1b2c3', 'Cessna 172 Skyhawk']]);
	const snapshot = { time: 1, planes: [{ id: 'a1b2c3' }, { id: 'ffffff' }] };
	assert.deepEqual(addModels(snapshot, models), {
		time: 1,
		planes: [{ id: 'a1b2c3', model: 'Cessna 172 Skyhawk' }, { id: 'ffffff', model: null }],
	});
});
