import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseSeattle } from "../../sources/seattle.js";

const rows = JSON.parse(readFileSync(new URL("../fixtures/seattle/rows.json", import.meta.url), "utf8"));
const inspections = parseSeattle(rows);

test("groups violation rows by inspection serial number", () => {
	assert.equal(rows.length, 9);
	assert.deepEqual(inspections.map(inspection => [inspection.id, inspection.violations.length]), [
		["PFE-RT-109257-2026", 6],
		["PFE-RT-116381-2026", 0],
		["PFE-RT-116388-2026", 1]
	]);
});

test("builds a full record", () => {
	assert.deepEqual(inspections[2], {
		id: "PFE-RT-116388-2026",
		restaurant: "BALLARD MARKET",
		address: "1400 NW 56TH ST",
		date: "2026-11-02T00:00:00.000",
		score: "5.00",
		result: "Satisfactory",
		violations: [{ text: "4100 - Warewashing facilities properly installed, maintained, used; sanitizer concentration; test strips available and used", severity: "BLUE" }],
		notes: ""
	});
});

test("keeps an inspection whose rows have no violation text", () => {
	assert.equal(inspections[1].violations.length, 0);
	assert.equal(inspections[1].result, "Satisfactory");
});
