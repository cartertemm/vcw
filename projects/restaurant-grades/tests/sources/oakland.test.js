import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseOakland } from "../../sources/oakland.js";

const rows = JSON.parse(readFileSync(new URL("../fixtures/oakland/rows.json", import.meta.url), "utf8"));
const inspections = parseOakland(rows);

test("groups violation rows by facility and date", () => {
	assert.equal(rows.length, 8);
	assert.deepEqual(inspections.map(inspection => [inspection.id, inspection.violations.length]), [
		["FA0006699-2026-06-25", 5],
		["FA0307772-2026-06-25", 3]
	]);
});

test("builds a full record", () => {
	assert.deepEqual(inspections[1], {
		id: "FA0307772-2026-06-25",
		restaurant: "C TOWN MINI MART",
		address: "2550 SEMINARY AVE, OAKLAND",
		date: "2026-06-25",
		score: null,
		result: "Green",
		violations: [
			{ text: "Adequate handwashing facilities supplied & accessi", severity: null },
			{ text: "Equipment/Utensils - approved installed clean g", severity: null },
			{ text: "Premises personal/cleaning items vermin-proofing", severity: null }
		],
		notes: ""
	});
});
