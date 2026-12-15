import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanAirlineName, mergeAirlineNames, parseDesignators } from '../faa-designators.js';

test('cleanAirlineName drops legal suffixes and places', () => {
	assert.equal(cleanAirlineName('UNITED AIRLINES, INC. (CHICAGO, IL)'), 'United Airlines');
	assert.equal(cleanAirlineName('ADVANCED AIR, LLC'), 'Advanced Air');
	assert.equal(cleanAirlineName('NETJETS AVIATION, INC. (COLUMBUS, OH)'), 'Netjets Aviation');
});

test('cleanAirlineName keeps the name a company does business as', () => {
	assert.equal(cleanAirlineName('WESTWIND SCHOOL OF AERONAUTICS, PHOENIX, LLC, DBA UNITED AVIATE ACADEMY'), 'United Aviate Academy');
	assert.equal(cleanAirlineName('AEKO KULA, INC. D/B/A ALOHA AIR CARGO (HONOLULU, HI)'), 'Aloha Air Cargo');
});

test('cleanAirlineName keeps small words lowercase', () => {
	assert.equal(cleanAirlineName('CALIFORNIA DEPARTMENT OF FORESTRY AND FIRE PROTECTION (MCCLELLAN, CA)'), 'California Department of Forestry and Fire Protection');
});

test('parseDesignators reads code and company from the FAA table', () => {
	const html = `<table>
		<tr><th>3&#8208;Ltr</th><th>Company</th><th>Country</th><th>Telephony</th></tr>
		<tr><td>CFR</td><td>CALIFORNIA DEPARTMENT OF FORESTRY AND FIRE PROTECTION (MCCLELLAN, CA)</td><td>UNITED STATES</td><td>CALFIRE</td></tr>
		<tr><td>WSN</td><td>ADVANCED AIR, LLC</td><td>UNITED STATES</td><td>WINGSPAN</td></tr>
		<tr><td>AAT</td><td>AUSTRIAN AIR SERVICES &amp; TRAINING</td><td>AUSTRIA</td><td></td></tr>
	</table>`;
	assert.deepEqual(parseDesignators(html), {
		CFR: 'California Department of Forestry and Fire Protection',
		WSN: 'Advanced Air',
		AAT: 'Austrian Air Services & Training',
	});
});

test('mergeAirlineNames keeps brand names for scheduled airlines and FAA names for the rest', () => {
	const standing = { SKW: 'SkyWest Airlines', CFR: 'Africa One', OLD: 'Old Airline' };
	const faa = { SKW: 'Sky West Aviation', CFR: 'California Department of Forestry and Fire Protection', WSN: 'Advanced Air' };
	assert.deepEqual(mergeAirlineNames(standing, faa, { SKW: {} }), {
		SKW: 'SkyWest Airlines',
		CFR: 'California Department of Forestry and Fire Protection',
		OLD: 'Old Airline',
		WSN: 'Advanced Air',
	});
});
