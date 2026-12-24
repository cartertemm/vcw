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

test("every category has enough questions at every difficulty", () => {
	const byCategory = Object.groupBy(questions, (entry) => entry.category);
	assert.equal(Object.keys(byCategory).length, 12);
	for (const [category, entries] of Object.entries(byCategory)) {
		assert.ok(entries.length >= 500, `${category}: ${entries.length}`);
		for (const difficulty of ["basic", "intermediate", "advanced"]) {
			const count = entries.filter((entry) => entry.difficulty === difficulty).length;
			assert.ok(count >= 150, `${category} ${difficulty}: ${count}`);
		}
	}
});
