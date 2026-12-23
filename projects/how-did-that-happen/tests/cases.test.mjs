import test from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./load-script.mjs";

const PACKS = {
	clean: loadScript("cases/clean.js", "cleanCases"),
	nsfw: loadScript("cases/nsfw.js", "nsfwCases"),
};
const FILLED_FIELDS = ["text", "answer", "note"];

test("no case appears twice", () => {
	const ids = Object.values(PACKS).flat().map(item => item.id);
	assert.equal(new Set(ids).size, ids.length);
});

for (const [pack, cases] of Object.entries(PACKS)) {
	test(`every ${pack} case is complete`, () => {
		for (const item of cases) {
			for (const field of FILLED_FIELDS) {
				assert.ok(item[field].trim(), `${item.id} has no ${field}`);
			}
			assert.equal(item.year, Number(item.id.split("-")[0]), item.id);
			assert.ok(item.details.length, item.id);
		}
	});

	test(`every ${pack} case has one blank, with no "a" or "an" before it`, () => {
		for (const item of cases) {
			assert.equal(item.text.split("___").length, 2, item.id);
			assert.doesNotMatch(item.text, /\ban? ___/i, item.id);
		}
	});

	test(`every ${pack} case has four different choices`, () => {
		for (const item of cases) {
			const choices = [item.answer, ...item.wrong].map(choice => choice.toLowerCase());
			assert.equal(new Set(choices).size, 4, item.id);
		}
	});

	test(`no ${pack} question names its answer`, () => {
		for (const item of cases) {
			const thing = item.answer.toLowerCase().replace(/^(an?|the|his|her|their|some) /, "");
			assert.ok(!item.text.toLowerCase().split(/[^a-z0-9'-]+/).join(" ").includes(` ${thing} `), item.id);
		}
	});
}
