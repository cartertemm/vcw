import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseFacilities, parseInspections, parseResults } from "../../sources/tucson.js";

const load = name => JSON.parse(readFileSync(new URL(`../fixtures/tucson/${name}.json`, import.meta.url), "utf8"));

test("parses facilities", () => {
	const facilities = parseFacilities(load("facilities"));
	assert.equal(facilities.length, 3);
	assert.deepEqual(facilities[0], {
		id: "3d16a435-4164-4702-9f14-9b59df50786d",
		name: "100 Boil Pot & Grill",
		address: "625 E Wetmore Rd Ste 109, Tucson AZ 85705",
		lastInspectionDate: "2026-09-02"
	});
	assert.match(facilities[1].address, /GREEN VALLEY/);
});

test("parses inspections", () => {
	assert.deepEqual(parseInspections(load("inspections")), [
		{ id: "c9a33297-aa4b-4dbb-a5eb-22783219ce5a", date: "2025-10-29", result: "Educational", notes: "" },
		{ id: "cedd8bb6-9aac-4074-b0d7-2f48328963aa", date: "2026-09-02", result: "Good", notes: "" }
	]);
});

test("parses results into violations and notes", () => {
	const { violations, notes } = parseResults(load("results"));
	assert.equal(violations.length, 2);
	assert.deepEqual(violations[0], { text: "Proper cooling time and temperatures ", severity: "Priority" });
	assert.equal(violations[1].severity, "Core");
	assert.match(notes, /^all employees to review and sign \/ date form 1B provided OSERVED LARGE STOCK POT/);
});
