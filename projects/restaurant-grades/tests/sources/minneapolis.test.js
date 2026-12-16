import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseMinneapolis } from "../../sources/minneapolis.js";

const rows = JSON.parse(readFileSync(new URL("../fixtures/minneapolis/rows.json", import.meta.url), "utf8"));

test("groups violation rows into inspections in arrival order", () => {
	const records = parseMinneapolis(rows);
	assert.equal(rows.length, 6);
	assert.deepEqual(records.map(record => [record.id, record.violations.length]), [["4079491", 2], ["4080031", 0], ["4089168", 2]]);
});

test("builds a full record with notes from inspector comments", () => {
	const record = parseMinneapolis(rows).find(fields => fields.id === "4089168");
	assert.deepEqual(record, {
		id: "4089168",
		restaurant: "FUSION SUSHI",
		address: "222 HENNEPIN AVE",
		date: 1796130900000,
		score: 94,
		result: "Complete",
		violations: [
			{ text: "For mechanical dishwashing machines using hot water sanitizing, the surface temperature of the utensils and equipment must reach 160 degrees F or higher.", severity: "Priority1" },
			{ text: "Have an item to verify the surface temperature of dishes reaches 160 degrees F inside mechanical hot water dishwashers.", severity: "Priority2" }
		],
		notes: "High Temperature dish machine was run over several cycles and the irreversible thermometer did not reach 160F. Because the sanitizing rinse cycle is not heating dishes to 160F, they are not being sanitized. Discussed with Person In Charge to use the 3 basin sink to wash all dishes until the dish machine was repaired and an irreversible thermometer or temperature sticker reached 160F when run through the machine. Once machine has been repaired and is functioning as required, it can be used again. There was no irreversible thermometer or temperature stickers available to monitor the hot water sanitizing rinse cycle of the high temperature dish machine at the time of inspection. Dishwashing staff stated they were reading the temperatures off the machine's digital screen to write down their rinse temperatures. Provide a method independent from the machine that monitors the dish machine's hot water sanitizing rinse cycle, either a maximum registering thermometer or temperature stickers and maintain these on site at all times."
	});
});

test("an inspection with no violations keeps an empty list", () => {
	const record = parseMinneapolis(rows).find(fields => fields.id === "4080031");
	assert.deepEqual(record.violations, []);
	assert.equal(record.notes, "");
	assert.equal(record.score, 100);
});
