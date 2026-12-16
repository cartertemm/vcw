import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkCity, buildGrades, toScript } from "../build.js";

const load = name => JSON.parse(readFileSync(new URL(`./fixtures/build/${name}`, import.meta.url), "utf8"));

test("buildGrades sorts grossest first and sentence cases notes", () => {
	const grades = buildGrades([load("a.json"), load("b.json")]);
	assert.deepEqual(grades.map(city => city.slug), ["beta", "alpha"]);
	assert.equal(grades[1].worstNotes[0].note, "Observed mice in dry storage.");
});

test("buildGrades breaks score ties by name", () => {
	const a = { ...load("a.json"), score: 50 };
	const b = { ...load("b.json"), score: 50 };
	assert.deepEqual(buildGrades([b, a]).map(city => city.slug), ["alpha", "beta"]);
});

test("checkCity names the file and the bad field", () => {
	assert.doesNotThrow(() => checkCity(load("a.json"), "a.json"));
	assert.throws(() => checkCity({ ...load("a.json"), score: 140 }, "a.json"), /a\.json.*score/);
	assert.throws(() => checkCity({ ...load("a.json"), short: "" }, "a.json"), /a\.json.*short/);
	assert.throws(() => checkCity({ ...load("a.json"), worstNotes: [{ restaurant: "x" }] }, "a.json"), /a\.json.*worstNotes/);
});

test("toScript sets window.GRADES", () => {
	const script = toScript([{ slug: "a" }]);
	const window = {};
	new Function("window", script)(window);
	assert.deepEqual(window.GRADES, [{ slug: "a" }]);
});
