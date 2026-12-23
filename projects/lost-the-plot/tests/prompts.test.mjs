import test from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./load-script.mjs";

const clean = loadScript("prompts/clean.js", "cleanPrompts");
const nsfw = loadScript("prompts/nsfw.js", "nsfwPrompts");

const all = [...clean, ...nsfw];

test("each pack has enough prompts", () => {
	assert.ok(clean.length >= 500, `clean has ${clean.length}`);
	assert.ok(nsfw.length >= 250, `nsfw has ${nsfw.length}`);
});

test("no prompt appears twice", () => {
	const seen = new Set();
	const repeats = all.filter(prompt => {
		const key = prompt.toLowerCase();
		return seen.has(key) || !seen.add(key);
	});
	assert.deepEqual(repeats, []);
});

test("every prompt is an unfinished sentence", () => {
	assert.deepEqual(all.filter(prompt => !/^[A-Z].*([a-z,]| I)$/.test(prompt)), []);
});
