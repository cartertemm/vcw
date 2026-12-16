import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseLasVegas } from "../../sources/las-vegas.js";

const read = name => readFileSync(new URL(`../fixtures/las-vegas/${name}.csv`, import.meta.url), "utf8");
const records = parseLasVegas({
	establishments: read("restaurant_establishments"),
	inspections: read("restaurant_inspections"),
	violations: read("restaurant_violations")
});

test("keeps only establishments in Las Vegas", () => {
	assert.deepEqual(records.map(record => record.id), ["1030372", "118676", "1000011"]);
});

test("joins establishment and maps violation ids", () => {
	assert.deepEqual(records[1], {
		id: "118676",
		restaurant: "ALCHEMIST KITCHEN",
		address: "4300 SPRING MOUNTAIN RD STE 101",
		date: "2026-11-04 00:00:00",
		score: "5",
		result: "A",
		violations: [
			{ text: "Food wholesome; not spoiled, contaminated, or adulterated.", severity: null },
			{ text: "Small wares approved, properly designed, in good repair.", severity: null }
		],
		notes: ""
	});
});

test("an inspection with no violation ids has none", () => {
	assert.deepEqual(records[2].violations, []);
});
