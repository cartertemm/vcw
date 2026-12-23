import { test } from "node:test";
import assert from "node:assert/strict";
import { JOBS, SOURCES } from "../jobs.js";

const LOWEST_PLAUSIBLE_PAY = 25000;
const HIGHEST_PLAUSIBLE_PAY = 500000;

test("every job has a title, a known place, and a plausible yearly salary", () => {
	const places = new Set(SOURCES.map(source => source.place));
	for (const job of JOBS) {
		assert.ok(job.title.trim(), JSON.stringify(job));
		assert.ok(places.has(job.place), JSON.stringify(job));
		assert.ok(Number.isInteger(job.pay), JSON.stringify(job));
		assert.ok(job.pay >= LOWEST_PLAUSIBLE_PAY && job.pay <= HIGHEST_PLAUSIBLE_PAY, JSON.stringify(job));
	}
});

test("jobs hold only a title, a place, and pay", () => {
	for (const job of JOBS) assert.deepEqual(Object.keys(job), ["title", "place", "pay"]);
});

test("no title repeats within a place", () => {
	const keys = JOBS.map(job => `${job.title}, ${job.place}`);
	assert.equal(new Set(keys).size, keys.length);
});

test("every place has jobs, a link, and a date", () => {
	assert.equal(SOURCES.length, 5);
	for (const source of SOURCES) {
		assert.ok(JOBS.some(job => job.place === source.place));
		assert.match(source.url, /^https:\/\//);
		assert.match(source.updated, /^\d{4}-\d{2}-\d{2}$/);
	}
});
