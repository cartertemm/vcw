import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseChicagoRow } from "../../sources/chicago.js";

const rows = JSON.parse(readFileSync(new URL("../fixtures/chicago/rows.json", import.meta.url), "utf8"));

test("parses a row with violations and comments", () => {
	assert.deepEqual(parseChicagoRow(rows[1]), {
		id: "2646116",
		restaurant: "DUNKIN DONUTS",
		address: "5615 S HARLEM AVE",
		date: "2026-11-02T00:00:00.000",
		score: null,
		result: "Pass",
		violations: [
			{ text: "53. TOILET FACILITIES: PROPERLY CONSTRUCTED, SUPPLIED, & CLEANED", severity: null },
			{ text: "55. PHYSICAL FACILITIES INSTALLED, MAINTAINED & CLEAN", severity: null }
		],
		notes: "OBSERVED NO COVERED RECEPTACLE IN WOMENS RESTROOM. INSTRUCTED PERSON IN CHARGE TO INSTALL COVERED REEPTACLE. OBSERVED DEBRIS ON FLOORS IN REAR PREP AREA ON SIDE OF ICE MACHINE BEHING ROLLING RACKS. INSTRUCTED PERSON IN CHARGE TO CLEAN UNDER SHELVES AND TABLES."
	});
});

test("splits every violation part", () => {
	const fields = parseChicagoRow(rows[0]);
	assert.equal(fields.violations.length, 2);
	assert.equal(fields.violations[1].text, "61. SUMMARY REPORT DISPLAYED AND VISIBLE TO THE PUBLIC");
	assert.match(fields.notes, /^N2-101\.11\t NO CERTIFIED FOOD MANAGER/);
});

test("handles a row with no violations field", () => {
	const fields = parseChicagoRow(rows[2]);
	assert.deepEqual(fields.violations, []);
	assert.equal(fields.notes, "");
	assert.equal(fields.id, "2646117");
});
