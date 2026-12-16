import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { csvObjects } from "../../fetch/csv.js";
import { csvChunks, parseBoston } from "../../sources/boston.js";

const text = readFileSync(new URL("../fixtures/boston/inspections.csv", import.meta.url), "utf8");
const rows = csvObjects(text);

test("groups violation rows by license and time, and drops retail food", () => {
	assert.equal(rows.length, 5);
	const records = parseBoston(rows);
	assert.deepEqual(records.map(record => [record.id, record.violations.length]), [
		["537890-2026-05-29 15:33:54+00", 0],
		["381384-2026-01-06 14:37:22+00", 2]
	]);
});

test("builds a full record", () => {
	assert.deepEqual(parseBoston(rows)[1], {
		id: "381384-2026-01-06 14:37:22+00",
		restaurant: "110 Grill",
		address: "25  JAN KARSKI WY",
		date: "2026-01-06 14:37:22+00",
		score: null,
		result: "HE_Fail",
		violations: [
			{ text: "Consumption of Animal Foods that are Raw  Undercooked  or Not Otherwise Processed to Eliminate Pathogens (Pf)", severity: "**" },
			{ text: "Controlling Pests (Pf)", severity: "**" }
		],
		notes: "Cod & Swordfish listed on menu as being able to be undercooked  remove asterisk from these menu items. Fruit flies found outside the bathrooms on walls and airborne  clean to remove"
	});
});

test("an inspection with no violation text has empty violations and notes", () => {
	const record = parseBoston(rows)[0];
	assert.deepEqual(record.violations, []);
	assert.equal(record.notes, "");
	assert.equal(record.result, "HE_Pass");
});

test("chunks never split a quoted newline and keep every row", () => {
	const chunks = [...csvChunks(text, 1)];
	assert.equal(chunks.length, 5);
	assert.deepEqual(chunks.flatMap(chunk => csvObjects(chunk)), rows);
	const quoted = 'a,b\n1,"x\ny"\n2,z\n';
	assert.deepEqual([...csvChunks(quoted, 1)].flatMap(chunk => csvObjects(chunk)), [{ a: "1", b: "x\ny" }, { a: "2", b: "z" }]);
});
