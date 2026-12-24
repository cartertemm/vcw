import test from "node:test";
import assert from "node:assert/strict";
import "../game.js";

const {
	createGame, activeTeams, turnTeams, undo, setCredit,
	reveal, answerSolo, answerTurn, skip, advance, standings,
} = globalThis.Trivia;

function makeEntry(id, changes = {}) {
	return {
		id, category: "Music", difficulty: "basic", type: "multiple", needsChoices: false,
		question: `Question ${id}`, answer: "right", wrong: ["a", "b", "c"], ...changes,
	};
}

function makeContext(pool = Array.from({ length: 100 }, (_, i) => makeEntry(`q${i}`))) {
	return { pool, used: new Set(), random: Math.random };
}

function makeOptions(changes = {}) {
	return {
		mode: "teams", categories: ["Music"], difficulties: ["basic", "intermediate", "advanced"],
		count: 10, timer: 0, teams: 2, showChoices: true, steal: false, ...changes,
	};
}

test("questions match the settings and don't repeat until they run out", () => {
	const pool = [makeEntry("a"), makeEntry("b"), makeEntry("c", { category: "Sports" }), makeEntry("d", { difficulty: "advanced" })];
	const context = makeContext(pool);
	context.used.add("c");
	let state = createGame(makeOptions({ difficulties: ["basic"] }), context);
	const first = state.question.id;
	state = skip(state, context);
	assert.deepEqual([first, state.question.id].sort(), ["a", "b"]);
	skip(state, context);
	assert.equal(context.used.size, 2);
	assert.ok(context.used.has("c"));
});

test("small categories come up as often as large ones", () => {
	const pool = [
		...Array.from({ length: 900 }, (_, i) => makeEntry(`m${i}`)),
		...Array.from({ length: 300 }, (_, i) => makeEntry(`s${i}`, { category: "Sports" })),
	];
	let sports = 0;
	for (let i = 0; i < 400; i++) {
		const { question } = createGame(makeOptions({ categories: ["Music", "Sports"] }), makeContext(pool));
		sports += question.category === "Sports";
	}
	assert.ok(sports > 140 && sports < 260, `${sports} of 400`);
});

test("choices hold the answer, and needsChoices overrides hidden choices", () => {
	const hidden = createGame(makeOptions({ showChoices: false }), makeContext([makeEntry("a")]));
	assert.deepEqual(hidden.question.choices.toSorted(), ["a", "b", "c", "right"]);
	assert.equal(hidden.question.showChoices, false);
	const needed = createGame(makeOptions({ showChoices: false }), makeContext([makeEntry("a", { needsChoices: true })]));
	assert.equal(needed.question.showChoices, true);
});

test("choices are shuffled", () => {
	const context = { ...makeContext([makeEntry("a")]), random: () => 0 };
	assert.notEqual(createGame(makeOptions(), context).question.choices[0], "right");
});

test("solo always shows choices and never steals", () => {
	const { settings } = createGame(makeOptions({ mode: "solo", showChoices: false, steal: true }), makeContext());
	assert.equal(settings.showChoices, true);
	assert.equal(settings.steal, false);
});

test("intermediate questions are worth 2 points", () => {
	const context = makeContext([makeEntry("a", { difficulty: "intermediate" })]);
	assert.deepEqual(setCredit(reveal(createGame(makeOptions(), context)), [1]).scores, [0, 2]);
});

test("solo counts right answers by category and treats a timeout as wrong", () => {
	const context = makeContext();
	let state = createGame(makeOptions({ mode: "solo", count: 2 }), context);
	state = advance(answerSolo(state, "right"), context);
	state = advance(answerSolo(state, null), context);
	assert.equal(state.finished, true);
	assert.deepEqual(state.results, { Music: { right: 1, asked: 2 } });
});

test("credit scores by difficulty, can be changed, and is refunded by skip", () => {
	const context = makeContext([makeEntry("a", { difficulty: "advanced" }), makeEntry("b", { difficulty: "advanced" })]);
	let state = reveal(createGame(makeOptions({ teams: 3 }), context));
	state = setCredit(state, [0, 2]);
	assert.deepEqual(state.scores, [3, 0, 3]);
	state = setCredit(state, [1]);
	assert.deepEqual(state.scores, [0, 3, 0]);
	assert.deepEqual(undo(state).scores, [3, 0, 3]);
	state = skip(state, context);
	assert.deepEqual(state.scores, [0, 0, 0]);
	assert.equal(state.number, 1);
});

test("undo returns to the previous question", () => {
	const context = makeContext();
	const scored = setCredit(reveal(createGame(makeOptions(), context)), [0]);
	const back = undo(advance(scored, context));
	assert.equal(back.question.id, scored.question.id);
	assert.equal(back.phase, "revealed");
	assert.deepEqual(back.credited, [0]);
});

test("undo brings back a skipped question and its points", () => {
	const context = makeContext();
	const scored = setCredit(reveal(createGame(makeOptions(), context)), [0]);
	const back = undo(skip(scored, context));
	assert.equal(back.question.id, scored.question.id);
	assert.deepEqual(back.scores, [1, 0]);
	assert.deepEqual(undo(back).scores, [0, 0]);
});

test("steal gives the next team one try", () => {
	const context = makeContext();
	const start = createGame(makeOptions({ steal: true, teams: 3 }), context);
	assert.equal(start.total, 12);
	assert.deepEqual(answerTurn(start, "right").scores, [1, 0, 0]);
	const missed = answerTurn(start, "a");
	assert.equal(missed.phase, "steal");
	assert.deepEqual(answerTurn(missed, "right").scores, [0, 1, 0]);
	const over = answerTurn(missed, null);
	assert.equal(over.phase, "revealed");
	assert.deepEqual(over.scores, [0, 0, 0]);
	assert.deepEqual(turnTeams(advance(over, context)), { current: 1, stealing: 2 });
	assert.equal(undo(missed).phase, "question");
});

test("steal leaves out true or false questions", () => {
	const context = makeContext([makeEntry("a", { type: "boolean", answer: "True", wrong: ["False"] }), makeEntry("b")]);
	assert.equal(createGame(makeOptions({ steal: true }), context).question.id, "b");
});

test("only tied leaders play the tiebreaker", () => {
	const context = makeContext();
	let state = createGame(makeOptions({ teams: 3, count: 1 }), context);
	state = advance(setCredit(reveal(state), [0, 2]), context);
	assert.equal(state.finished, false);
	assert.deepEqual(activeTeams(state), [0, 2]);
	state = advance(reveal(state), context);
	assert.deepEqual(activeTeams(state), [0, 2]);
	state = advance(setCredit(reveal(state), [2]), context);
	assert.equal(state.finished, true);
	assert.equal(standings(state)[0].team, 2);
});

test("a steal tiebreaker starts with the first tied team", () => {
	const context = makeContext();
	let state = createGame(makeOptions({ steal: true, teams: 5 }), context);
	for (let turn = 0; turn < 10; turn++) {
		const scores = turn < 3;
		state = advance(answerTurn(scores ? state : answerTurn(state, "a"), scores ? "right" : "b"), context);
	}
	assert.deepEqual(state.tied, [0, 1, 2]);
	assert.equal(turnTeams(state).current, 0);
});

test("a steal tiebreaker gives each tied team a turn before it ends", () => {
	const context = makeContext();
	let state = createGame(makeOptions({ steal: true, count: 2 }), context);
	state = advance(answerTurn(state, "right"), context);
	state = advance(answerTurn(state, "right"), context);
	assert.deepEqual(state.tied, [0, 1]);
	state = advance(answerTurn(state, "right"), context);
	assert.equal(state.finished, false);
	assert.equal(turnTeams(state).current, 1);
	state = advance(answerTurn(answerTurn(state, "a"), "b"), context);
	assert.equal(state.finished, true);
});
