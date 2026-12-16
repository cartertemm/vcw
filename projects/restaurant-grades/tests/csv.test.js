import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv, csvObjects } from "../fetch/csv.js";

test("parseCsv handles quotes, commas and newlines in fields", () => {
	assert.deepEqual(parseCsv('a,b\r\n"x, y","say ""hi""\nthere"\n'), [["a", "b"], ["x, y", 'say "hi"\nthere']]);
});

test("csvObjects uses trimmed headers and other delimiters", () => {
	assert.deepEqual(csvObjects(" name ;grade\nTaco;A\n", ";"), [{ name: "Taco", grade: "A" }]);
});
