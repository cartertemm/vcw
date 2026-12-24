import test from "node:test";
import assert from "node:assert/strict";
import "../data.js";

const questions = globalThis.TRIVIA_QUESTIONS;

test("every question can be played", () => {
	assert.ok(questions.length > 0);
	for (const entry of questions) {
		assert.ok(entry.question && entry.answer && entry.category, entry.id);
		assert.equal(entry.wrong.length, entry.type === "boolean" ? 1 : 3, entry.id);
		assert.ok(!entry.wrong.includes(entry.answer), entry.id);
	}
});

test("question ids are unique", () => {
	assert.equal(new Set(questions.map((entry) => entry.id)).size, questions.length);
});
