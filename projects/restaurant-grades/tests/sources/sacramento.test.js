import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseSacramento } from "../../sources/sacramento.js";

const rows = JSON.parse(readFileSync(new URL("../fixtures/sacramento/rows.json", import.meta.url), "utf8"));
const inspections = parseSacramento(rows);

test("keeps only addresses in the city of Sacramento", () => {
	assert.equal(rows.length, 8);
	assert.equal(inspections.length, 7);
	assert.ok(inspections.every(inspection => inspection.address.includes(", Sacramento ")));
});

test("builds a full record", () => {
	assert.deepEqual(inspections[4], {
		id: "FA0001060-2026-12-04-FOOD PREP ESTAB-ROUTINE",
		restaurant: "THE VILLAGE EXPRESS",
		address: "5990 14th Ave Ste B, Sacramento 95820-3200",
		date: "2026-12-04",
		score: null,
		result: "CONDITIONAL PASS",
		violations: [
			{ text: "Handwashing procedures", severity: null },
			{ text: "Handwashing facilities", severity: null }
		],
		notes: ""
	});
});

test("splits the violation list but not commas inside one phrase", () => {
	assert.deepEqual(inspections[6].violations.map(violation => violation.text), [
		"Food in good condition, safe, and unadulterated",
		"Handwashing facilities",
		"Hot and cold holding temperatures"
	]);
});

test("an inspection with no violation text has none", () => {
	assert.deepEqual(inspections[0].violations, []);
});
