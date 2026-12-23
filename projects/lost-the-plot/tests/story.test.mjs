import test from "node:test";
import assert from "node:assert/strict";
import { addSentence, clearStory, createGame, currentScreen, drawPrompt, startStory, tidySentence } from "../story.js";

const PACKS = { clean: ["A", "B", "C"], nsfw: ["X"] };

test("the prompt and the first player's words become one sentence", () => {
	const game = addSentence({ ...createGame(), prompt: "The wedding was fine until" }, "the goat arrived");
	assert.deepEqual(game.sentences, ["The wedding was fine until the goat arrived."]);
});

test("later sentences are stored on their own", () => {
	let game = startStory(createGame(), "clean", PACKS);
	game = addSentence(game, "one");
	game = addSentence(game, "Two!");
	assert.equal(game.sentences[1], "Two!");
});

test("tidySentence collapses whitespace and adds a period only after a letter or number", () => {
	assert.equal(tidySentence("  He \n left  "), "He left.");
	assert.equal(tidySentence("Él llegó"), "Él llegó.");
	assert.equal(tidySentence("Why?"), "Why?");
	assert.equal(tidySentence('"Run!"'), '"Run!"');
});

test("prompts do not repeat until the pack runs out", () => {
	let game = startStory(createGame(), "clean", PACKS);
	const seen = [game.prompt];
	game = drawPrompt(game, PACKS);
	seen.push(game.prompt);
	game = startStory(clearStory(game), "clean", PACKS);
	seen.push(game.prompt);
	assert.deepEqual(seen.sort(), ["A", "B", "C"]);
	assert.ok(PACKS.clean.includes(drawPrompt(game, PACKS).prompt));
});

test("each pack draws from its own prompts", () => {
	assert.equal(startStory(createGame(), "nsfw", PACKS).prompt, "X");
});

test("the screen follows the state of the story", () => {
	let game = createGame();
	assert.equal(currentScreen(game), "start");
	game = startStory(game, "clean", PACKS);
	assert.equal(currentScreen(game), "prompt");
	game = addSentence(game, "one");
	assert.equal(currentScreen(game), "pass");
	game = addSentence(game, "two", true);
	assert.equal(currentScreen(game), "end");
	assert.equal(currentScreen(clearStory(game)), "start");
});
