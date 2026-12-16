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

test("skips rows with the wrong column count and unknown violation ids, and logs both", () => {
	const messages = [];
	const inspections = `${read("restaurant_inspections")}1;PR0009085;too;few\n999;PR0009085;FA0005736;;2026-11-06 00:00:00;;L;916;5;A;A;;A Grade;92116,1;;\n`;
	const parsed = parseLasVegas({ establishments: read("restaurant_establishments"), inspections, violations: read("restaurant_violations") }, message => messages.push(message));
	assert.deepEqual(messages, ["skipped 1 rows with the wrong column count", "skipped 1 violation ids with no description"]);
	assert.deepEqual(parsed.at(-1).violations, [{ text: "Food wholesome; not spoiled, contaminated, or adulterated.", severity: null }]);
});
