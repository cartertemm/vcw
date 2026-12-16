import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseColumbusInspections, splitColumbusQuery } from "../../sources/columbus.js";

const load = name => JSON.parse(readFileSync(new URL(`../fixtures/columbus/${name}.json`, import.meta.url), "utf8"));

test("splits a query by one letter, then two", () => {
	const first = splitColumbusQuery({ Zip: "43201", FacilityName: "" });
	assert.equal(first.length, 36);
	assert.deepEqual(first[0], { Zip: "43201", FacilityName: "A" });
	assert.deepEqual(first.at(-1), { Zip: "43201", FacilityName: "9" });
	const second = splitColumbusQuery({ Zip: "43201", FacilityName: "A" });
	assert.equal(second.length, 36);
	assert.deepEqual(second[1], { Zip: "43201", FacilityName: "AB" });
	assert.deepEqual(splitColumbusQuery({ Zip: "43201", FacilityName: "AB" }), []);
});

test("parses inspections with violations", () => {
	const facility = load("search")[0];
	const records = parseColumbusInspections(load("inspections"), facility);
	assert.equal(records.length, 7);
	assert.equal(records[0].violations.length, 0);
	assert.deepEqual(records[5], {
		id: "4ab64f74-ea27-46bb-96ac-b1b700e5172f",
		restaurant: "ALQUERIA",
		address: "247 KING AVE",
		date: "2024-07-24T00:00:00",
		score: null,
		result: null,
		violations: [{ text: "Chlorine sanitizer, concentration, temperature, pH", severity: "critical" }],
		notes: "Observed the dishwasher sanitizer concentration was below 50ppm. Discussed with the PIC. He called for repair on the spot and will use the 3 compartment sink until the sanitizer is working correctly."
	});
	assert.equal(records[6].violations[0].severity, "non-critical");
});
