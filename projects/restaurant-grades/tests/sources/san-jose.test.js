import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseSanJose } from "../../sources/san-jose.js";

const load = name => JSON.parse(readFileSync(new URL(`../fixtures/san-jose/${name}.json`, import.meta.url), "utf8"));
const input = { businesses: load("businesses"), inspections: load("inspections"), violations: load("violations") };

test("keeps San Jose inspections only", () => {
	const records = parseSanJose(input);
	assert.equal(input.inspections.length, 4);
	assert.deepEqual(records.map(record => record.id), ["DA0D0NNDB", "DA0EBTA1F", "DA0SHVIVT"]);
});

test("joins business, violations and comments", () => {
	const record = parseSanJose(input).find(fields => fields.id === "DA0EBTA1F");
	assert.deepEqual(record, {
		id: "DA0EBTA1F",
		restaurant: "POPEYE'S CHICKEN & BISCUITS #9153",
		address: "1551 SARATOGA AV",
		date: "20261123",
		score: "92",
		result: "G",
		violations: [
			{ text: "Hot and cold water available", severity: null },
			{ text: "Floor, walls, ceilings: built,maintained, clean", severity: null },
			{ text: "Sewage and wastewater properly disposed", severity: null }
		],
		notes: "Delayed hot water. Both handwash sinks and 3-compartment sink in kitchen took about 3 minutes to reach minimum required temperatures of 100F.\n\n[CA] Hot water generation and distribution systems shall be sufficient to meet the peak hot water demands throughout the food facility.\nNote: Recommend maintenance on water heater/ recirculation pump so hot water is readily available at all sinks. 1. Soiled cardboard next to fryers against wall.\n2. Flour and breading food debris build up throughout kitchen.\n\n[CA] Walls and/or floors in food preparation area shall be kept clean. Mop sink filled with 2 inches of standing waste water (no over over flow). PIC stated mop sink was clogged.\n\n[CA] Liquid waste shall drain properly through approved plumbing in janitorial sink."
	});
});

test("puts the inspection comment before violation comments and handles no score", () => {
	const records = parseSanJose(input);
	const withComment = records.find(fields => fields.id === "DA0SHVIVT");
	assert.match(withComment.notes, /^Notes: \n\n Dom inquired/);
	assert.match(withComment.notes, /lacks a self closing device/);
	const noViolations = records.find(fields => fields.id === "DA0D0NNDB");
	assert.equal(noViolations.score, null);
	assert.deepEqual(noViolations.violations, []);
	assert.match(noViolations.notes, /^This is the first follow up inspection/);
});
