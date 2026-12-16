import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseSanDiego } from "../../sources/san-diego.js";

const json = JSON.parse(readFileSync(new URL("../fixtures/san-diego/search.json", import.meta.url), "utf8"));
const records = parseSanDiego(json);

test("makes one record per inspection", () => {
	assert.deepEqual(records.map(record => record.id), ["8093831", "8089237", "8089235", "7971395", "8097494", "8089047", "8007024", "8089047"]);
});

test("builds a full record with a major violation", () => {
	assert.deepEqual(records[6], {
		id: "8007024",
		restaurant: "ST VINCENT DE PAUL",
		address: "1501 IMPERIAL AVE, SAN DIEGO, CA 92101-7600",
		date: "2026-08-20",
		score: "94",
		result: "A",
		violations: [
			{ text: "7. Proper hot & cold holding temperatures", severity: null },
			{ text: "9. Proper cooling methods", severity: "major" }
		],
		notes: ""
	});
});

test("an inspection with no grade has no score or result", () => {
	assert.deepEqual([records[0].score, records[0].result], [null, null]);
});

test("skips facilities outside San Diego", () => {
	assert.deepEqual(parseSanDiego({ result: [{ ...json.result[0], city: "CORONADO" }] }), []);
});
