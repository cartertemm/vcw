import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { addPlaneDetails, formatModel, ownerName, parseAircraftDb } from '../aircraft-models.js';

const NO_FLAGS = '00';

test('formatModel turns all-caps maker names into title case', () => {
	assert.equal(formatModel('CESSNA 172 Skyhawk'), 'Cessna 172 Skyhawk');
	assert.equal(formatModel('BOMBARDIER BD-700 Global 7000/7500'), 'Bombardier BD-700 Global 7000/7500');
	assert.equal(formatModel('ATR 72-600'), 'ATR 72-600');
});

test('ownerName formats company owners', () => {
	assert.equal(ownerName('WORLDWIDE AIRCRAFT SERVICES INC', 'N85LJ', NO_FLAGS), 'Worldwide Aircraft Services Inc');
	assert.equal(ownerName('GV AIR INC', 'N3517G', NO_FLAGS), 'GV Air Inc');
	assert.equal(ownerName('NETJETS SALES INC', 'N102QS', NO_FLAGS), 'Netjets Sales Inc');
	assert.equal(ownerName('COOK CHILDRENS HEALTH CARE SYSTEM, INC', 'N917TL', NO_FLAGS), 'Cook Childrens Health Care System Inc');
	assert.equal(ownerName('COVENTRY AIR LLC', 'N357BD', NO_FLAGS), 'Coventry Air LLC');
	assert.equal(ownerName('CHARLOTTE-MECKLENBURG HOSPITAL AUTHORITY', 'N265CM', NO_FLAGS), 'Charlotte-Mecklenburg Hospital Authority');
	assert.equal(ownerName('GENERAL AVIATION MAINTENANCE PTY. LTD.', 'VH1', NO_FLAGS), 'General Aviation Maintenance Pty. Ltd.');
});

test('ownerName shows people and trusts', () => {
	assert.equal(ownerName('BAUMGARTNER MATTHEW J, BAUMGARTNER LAURIE A', 'N9031J', NO_FLAGS), 'Baumgartner Matthew J, Baumgartner Laurie A');
	assert.equal(ownerName('SMITH JOHN', 'N1', NO_FLAGS), 'Smith John');
	assert.equal(ownerName('SMITH FAMILY TRUST', 'N1', NO_FLAGS), 'Smith Family Trust');
});

test('ownerName shows the business a person does business as', () => {
	assert.equal(ownerName('SMITH JOHN DBA SMITH AVIATION', 'N1', NO_FLAGS), 'Smith Aviation');
});

test('ownerName drops shell companies and status notes', () => {
	assert.equal(ownerName('N365AV LLC', 'N365AV', NO_FLAGS), null);
	assert.equal(ownerName('365AV LLC', 'N365AV', NO_FLAGS), null);
	assert.equal(ownerName('SALE REPORTED', 'N2069Y', NO_FLAGS), null);
	assert.equal(ownerName('CANCELLED/NOT ASSIGNED', 'N1', NO_FLAGS), null);
	assert.equal(ownerName('Miscode - VARIOUS', '', NO_FLAGS), null);
	assert.equal(ownerName('', 'N1', NO_FLAGS), null);
	assert.equal(ownerName('N390SF LLC', 'N123AB', NO_FLAGS), null);
	assert.equal(ownerName('1521 LLC', 'N123AB', NO_FLAGS), null);
});

test('ownerName respects owner privacy programs', () => {
	assert.equal(ownerName('ACME AVIATION LLC', 'N1', '0010'), null);
	assert.equal(ownerName('ACME AVIATION LLC', 'N1', '0001'), null);
	assert.equal(ownerName('SMITH JOHN', 'N1', '0001'), null);
});

test('parseAircraftDb maps lowercase icao24 to model and owner', () => {
	const csv = 'A1B2C3;N123AB;C172;00;CESSNA 172 Skyhawk;2001;ACME AVIATION LLC;\nA1B2C4;N124AB;C172;00;CESSNA 172 Skyhawk;;SMITH JOHN;\n000001;;;10;;;Miscode;\n';
	const details = parseAircraftDb(gzipSync(csv));
	assert.deepEqual(details.get('a1b2c3'), { model: 'Cessna 172 Skyhawk', operator: 'Acme Aviation LLC' });
	assert.deepEqual(details.get('a1b2c4'), { model: 'Cessna 172 Skyhawk', operator: 'Smith John' });
	assert.equal(details.has('000001'), false);
});

test('addPlaneDetails adds model and operator to each plane, or null', () => {
	const details = new Map([['a1b2c3', { model: 'Cessna 172 Skyhawk', operator: 'Acme Aviation LLC' }]]);
	const snapshot = { time: 1, planes: [{ id: 'a1b2c3' }, { id: 'ffffff' }] };
	assert.deepEqual(addPlaneDetails(snapshot, details), {
		time: 1,
		planes: [
			{ id: 'a1b2c3', model: 'Cessna 172 Skyhawk', operator: 'Acme Aviation LLC' },
			{ id: 'ffffff', model: null, operator: null },
		],
	});
});
