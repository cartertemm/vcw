import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseSanFrancisco } from "../../sources/san-francisco.js";

const rows = JSON.parse(readFileSync(new URL("../fixtures/san-francisco/rows.json", import.meta.url), "utf8"));

test("splits violation codes and keeps their descriptions", () => {
	assert.deepEqual(parseSanFrancisco([rows[1]])[0], {
		id: "FYF120446-2026-11-02",
		restaurant: "HARAZ COFFEE HOUSE",
		address: "1452   FRANKLIN ST",
		date: "2026-11-02T00:00:00.000",
		score: null,
		result: "Pass",
		violations: [
			{ text: "113996", severity: null },
			{ text: "113998", severity: null },
			{ text: "114037", severity: null },
			{ text: "114429", severity: null },
			{ text: "114429.3", severity: null },
			{ text: "114429.5 - Keep potentially hazardous foods (PHF) cold at 41°F or below or hot held at 135°F or above. Immediately discontinue storing PHF at room temperature.", severity: null }
		],
		notes: ""
	});
});

test("does not split on commas inside a code or a description", () => {
	const violations = parseSanFrancisco([rows[0]])[0].violations;
	assert.equal(violations.length, 6);
	assert.match(violations[0].text, /^114115 \(b,c\) - Maintain nonfood contact surfaces clean\./);
	assert.match(violations[5].text, /^114000 - Label all potentially hazardous foods .* Discard potentially hazardous foods, under Time as a Public Health Control, when 4 hours have elapsed\./);
});

test("an inspection with no codes has no violations", () => {
	assert.deepEqual(parseSanFrancisco([rows[2]])[0].violations, []);
});

test("merges rows that share an id into one inspection", () => {
	const second = { ...rows[1], violation_codes: "114099.6 - Wash fruits and vegetables." };
	const merged = parseSanFrancisco([rows[1], second]);
	assert.equal(merged.length, 1);
	assert.equal(merged[0].violations.length, 7);
	assert.equal(merged[0].violations[6].text, "114099.6 - Wash fruits and vegetables.");
});
