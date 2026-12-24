import test from "node:test";
import assert from "node:assert/strict";
import "../data.js";

const questions = globalThis.TRIVIA_QUESTIONS;

test("question ids are unique", () => {
	assert.equal(new Set(questions.map((entry) => entry.id)).size, questions.length);
});
