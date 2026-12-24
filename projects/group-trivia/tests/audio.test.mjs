import test from "node:test";
import assert from "node:assert/strict";
import "../audio.js";

const { createClock } = globalThis.TriviaAudio;
const TOTAL_MS = 15000;

function startClock(t) {
	t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
	const beeps = [];
	const clock = createClock(() => beeps.push(Date.now()));
	clock.start(TOTAL_MS);
	return { beeps, clock };
}

function run(t, ms) {
	for (let elapsed = 0; elapsed < ms; elapsed += 10) {
		t.mock.timers.tick(10);
	}
}

test("the clock beeps faster in each third and ends on time", (t) => {
	const { beeps } = startClock(t);
	run(t, TOTAL_MS * 2);
	const inThird = [0, 1, 2].map((third) =>
		beeps.filter((time) => Math.floor(time / TOTAL_MS * 3) === third).length);
	assert.ok(inThird[0] < inThird[1] && inThird[1] < inThird[2], inThird.join());
	assert.ok(beeps.at(-1) < TOTAL_MS);
});

test("a stopped clock is silent", (t) => {
	const { beeps, clock } = startClock(t);
	run(t, 2000);
	clock.stop();
	const count = beeps.length;
	run(t, TOTAL_MS);
	assert.equal(beeps.length, count);
});
