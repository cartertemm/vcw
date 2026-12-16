import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseLosAngeles } from "../../sources/los-angeles.js";

const read = name => readFileSync(new URL(`../fixtures/los-angeles/${name}`, import.meta.url), "utf8");
const records = parseLosAngeles({ inspections: read("inspections.csv"), violations: read("violations.csv") });

test("keeps only Los Angeles city inspections", () => {
	assert.deepEqual(records.map(record => record.id), ["DA5671348", "DA5671337", "DA5673886", "DA5677307"]);
});

test("joins violations on serial number", () => {
	assert.deepEqual(records[0], {
		id: "DA5671348",
		restaurant: "FIVE GUYS",
		address: "4737 VENICE BLVD",
		date: "01/02/2026",
		score: "97",
		result: "A",
		violations: [
			{ text: "PLUMBING: FIXTURES, BACKFLOW DEVICE, DRAINAGE", severity: null },
			{ text: "FLOORS, WALLS AND CEILINGS PROPERLY BUILT, MAINTAINED AND CLEAN", severity: null },
			{ text: "SIGNS POSTED; LAST INSPECTION REPORT AVAILABLE", severity: null }
		],
		notes: ""
	});
});

test("an inspection with no violation rows has none", () => {
	assert.deepEqual(records[3].violations, []);
});

test("ignores violation rows that are not out of compliance", () => {
	const violations = `${read("violations.csv")}DA5677307,AREA OF CONCERN,F050,# 51. PERMIT SUSPENSION,0.00\n`;
	const parsed = parseLosAngeles({ inspections: read("inspections.csv"), violations });
	assert.deepEqual(parsed[3].violations, []);
});
