import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseDetroit } from "../../sources/detroit.js";

const load = name => JSON.parse(readFileSync(new URL(`../fixtures/detroit/${name}.json`, import.meta.url), "utf8"));
const input = { establishments: load("establishments"), violations: load("violations") };

test("groups violations by inspection and drops unmatched or non restaurant ones", () => {
	assert.equal(input.violations.length, 8);
	assert.deepEqual(parseDetroit(input).map(record => [record.id, record.violations.length]), [["77325", 2], ["77382", 5]]);
});

test("builds a full record", () => {
	const record = parseDetroit(input).find(fields => fields.id === "77325");
	assert.deepEqual(record, {
		id: "77325",
		restaurant: "Salvation Army",
		address: "1627 W Fort St",
		date: "2026-11-19",
		score: null,
		result: null,
		violations: [
			{ text: "A FOOD specified in ¶ 3-501.17(A) or (B) shall be discarded if it:  \n    (1) Exceeds the temperature and time combination specified in ¶ 3-501.17(A),              except time that the product is frozen; (P)\n    (2) Is in a container or PACKAGE that does not bear a date or day; (P) or\n    (3) Is appropriately marked with a date or day that exceeds a temperature and              time combination as specified in ¶ 3-501.17(A). (P)  \n\n", severity: "Priority" },
			{ text: "A PLUMBING SYSTEM shall be:\r\n(A) Repaired according to LAW; (P) and\r\n(B) Maintained in good repair.\r\n", severity: "Core" }
		],
		notes: "Beyond consume by date Not repaired according to law"
	});
});

test("joins problem and correction text into notes", () => {
	const record = parseDetroit(input).find(fields => fields.id === "77382");
	assert.match(record.notes, /^Stored above 41 degrees F Discard /);
});
