import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsvLine, readCsv } from '../csv.js';

test('parseCsvLine splits plain cells', () => {
	assert.deepEqual(parseCsvLine('a,b,,d'), ['a', 'b', '', 'd']);
});

test('parseCsvLine keeps commas and doubled quotes inside quoted cells', () => {
	assert.deepEqual(parseCsvLine('1,"Smith, Jones","say ""hi""",x'), ['1', 'Smith, Jones', 'say "hi"', 'x']);
});

test('readCsv maps rows to header names and skips a BOM and blank lines', () => {
	const rows = readCsv('\uFEFFCode,Name\r\nUAL,United Airlines\r\n\r\nBAW,"British Airways"\r\n');
	assert.deepEqual(rows, [{ Code: 'UAL', Name: 'United Airlines' }, { Code: 'BAW', Name: 'British Airways' }]);
});
