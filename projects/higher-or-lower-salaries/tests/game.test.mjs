import { test } from "node:test";
import assert from "node:assert/strict";
import { MIN_PAY_RATIO, describePay, isCorrectPick, makeDeck } from "../game.js";
import { JOBS } from "../jobs.js";
import { updateTally } from "../modes/classic.js";
import { SURVIVAL_CORRECT_BONUS, SURVIVAL_START_SECONDS, SURVIVAL_WRONG_PENALTY, applyAnswer } from "../modes/survival.js";

const COOK = { title: "Cook", place: "Oregon", pay: 50000 };
const DENTIST = { title: "Dentist", place: "Oregon", pay: 200000 };
const ROUNDS = 2000;

test("isCorrectPick accepts only the job with the higher pay", () => {
	assert.equal(isCorrectPick([COOK, DENTIST], 1), true);
	assert.equal(isCorrectPick([COOK, DENTIST], 0), false);
	assert.equal(isCorrectPick([DENTIST, COOK], 0), true);
});

test("describePay names both jobs, places, and salaries", () => {
	assert.equal(describePay([COOK, DENTIST]), "Cook, Oregon: $50,000. Dentist, Oregon: $200,000.");
});

test("every pair from the real jobs is at least 10% apart", () => {
	const deck = makeDeck(JOBS);
	for (let round = 0; round < ROUNDS; round++) {
		const [low, high] = deck.nextPair().map(job => job.pay).sort((a, b) => a - b);
		assert.ok(high >= low * MIN_PAY_RATIO, `${low} and ${high}`);
	}
});

test("jobs do not repeat until the deck runs low", () => {
	const deck = makeDeck(JOBS);
	const seen = new Set();
	const pairsBeforeRepeat = Math.floor(JOBS.length / 4);
	for (let round = 0; round < pairsBeforeRepeat; round++) {
		for (const job of deck.nextPair()) {
			assert.ok(!seen.has(job), job.title);
			seen.add(job);
		}
	}
});

test("the higher salary is about as likely to come first as second", () => {
	const deck = makeDeck(JOBS);
	let first = 0;
	for (let round = 0; round < ROUNDS; round++) {
		if (isCorrectPick(deck.nextPair(), 0)) first += 1;
	}
	assert.ok(first > ROUNDS * 0.4 && first < ROUNDS * 0.6, `${first} of ${ROUNDS}`);
});

test("classic counts every answer and scores only right ones", () => {
	assert.deepEqual(updateTally({ correct: 2, total: 3 }, true), { correct: 3, total: 4 });
	assert.deepEqual(updateTally({ correct: 2, total: 3 }, false), { correct: 2, total: 4 });
});

test("survival adds time for a right answer and takes it for a wrong one", () => {
	const state = { secondsLeft: SURVIVAL_START_SECONDS, score: 5 };
	assert.deepEqual(applyAnswer(state, true), { secondsLeft: SURVIVAL_START_SECONDS + SURVIVAL_CORRECT_BONUS, score: 6 });
	assert.deepEqual(applyAnswer(state, false), { secondsLeft: SURVIVAL_START_SECONDS - SURVIVAL_WRONG_PENALTY, score: 5 });
});
