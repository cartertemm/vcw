import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseNewYork } from "../../sources/new-york.js";

const rows = JSON.parse(readFileSync(new URL("../fixtures/new-york/rows.json", import.meta.url), "utf8"));
const inspections = parseNewYork(rows);

test("groups violation rows into inspections and skips 1900 placeholders", () => {
	assert.equal(rows.length, 8);
	assert.deepEqual(inspections.map(inspection => inspection.violations.length), [3, 2, 0, 1]);
});

test("builds a full record from violation rows", () => {
	assert.deepEqual(inspections[1], {
		id: "40365632-2026-12-10-Cycle Inspection / Re-inspection",
		restaurant: "J&V FAMOUS PIZZA",
		address: "6322 18 AVENUE, Brooklyn",
		date: "2026-12-10T00:00:00.000",
		score: "10",
		result: "A",
		violations: [
			{ text: "08A: Establishment is not free of harborage or conditions conducive to rodents, insects or other pests.", severity: null },
			{ text: "04L: Evidence of mice or live mice in establishment's food or non-food areas.", severity: "critical" }
		],
		notes: ""
	});
});

test("keeps inspections with no violations and no grade", () => {
	assert.equal(inspections[2].violations.length, 0);
	assert.equal(inspections[2].result, null);
	assert.equal(inspections[2].score, null);
});
