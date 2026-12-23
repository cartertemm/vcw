import test from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./load-script.mjs";

loadScript("game.js");

const makeCase = id => ({ id, year: 1999, text: "A man fell off ___.", answer: "a llama", wrong: ["a roof", "a bus", "a stage"], note: "N" });
const PACKS = { clean: [1, 2, 3].map(makeCase), nsfw: [makeCase(9)] };

test("cases do not repeat until the pack runs out", () => {
	let state = { game: createGame() };
	const seen = [];
	for (let i = 0; i < 3; i++) {
		state = drawCase(state.game, PACKS);
		seen.push(state.current.id);
	}
	assert.deepEqual(seen.sort(), [1, 2, 3]);
	assert.ok(drawCase(state.game, PACKS).current);
});

test("a saved deck skips cases that were removed from the pack", () => {
	const game = { ...createGame(), decks: { clean: [77, 2] } };
	assert.equal(drawCase(game, PACKS).current.id, 2);
});

test("each pack draws its own cases", () => {
	assert.equal(drawCase(startGame(createGame(), "nsfw", "quiz"), PACKS).current.id, 9);
});

test("the choices are the answer and the three wrong ones", () => {
	assert.deepEqual(makeChoices(makeCase(1)).sort(), ["a bus", "a llama", "a roof", "a stage"]);
});

test("the score counts right answers and resets on a new game", () => {
	let game = scoreAnswer(scoreAnswer(createGame(), true), false);
	assert.deepEqual([game.right, game.total], [1, 2]);
	game = startGame(game, "clean", "quiz");
	assert.deepEqual([game.right, game.total], [0, 0]);
});

test("fillBlank puts the answer in the sentence", () => {
	assert.equal(fillBlank(makeCase(1)), "A man fell off a llama.");
	assert.equal(fillBlank({ text: "___ bit a man.", answer: "a llama" }), "A llama bit a man.");
});
