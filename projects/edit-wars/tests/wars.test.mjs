import { test } from "node:test";
import assert from "node:assert/strict";
import "../wars.js";

const { isRevertSummary, cleanSummary, toEdit, createTracker, WINDOW_MS } = globalThis.Wars;
const START = Date.parse("2026-12-15T12:00:00Z");

function edit(overrides) {
	return { pageId: 1, title: "Cats", user: "A", revId: 1, sha: "s1", priorSha: "s0", comment: "", time: START, ...overrides };
}

function pageChange(overrides) {
	return {
		wiki_id: "enwiki",
		page_change_kind: "edit",
		dt: "2026-12-15T12:00:00Z",
		page: { page_id: 7, page_title: "Dogs", namespace_id: 0 },
		performer: { user_text: "Ann", is_bot: false },
		revision: { rev_id: 99, rev_sha1: "new", rev_dt: "2026-12-15T12:00:00Z", comment: "hi" },
		prior_state: { revision: { rev_sha1: "old" } },
		...overrides
	};
}

test("isRevertSummary matches common English revert summaries", () => {
	assert.ok(isRevertSummary("Undid revision 123 by Foo (talk)"));
	assert.ok(isRevertSummary("Reverted edits by Foo (talk) to last version by Bar"));
	assert.ok(isRevertSummary("rv vandalism"));
	assert.ok(!isRevertSummary("Reverend biography update"));
	assert.ok(!isRevertSummary("Added a source"));
	assert.ok(!isRevertSummary(undefined));
});

test("cleanSummary turns wiki links into plain text", () => {
	assert.equal(
		cleanSummary("Undid revision [[Special:Diff/123|123]] by [[Special:Contributions/Foo|Foo]] ([[User talk:Foo|talk]])"),
		"Undid revision 123 by Foo (talk)"
	);
	assert.equal(cleanSummary("see [[WP:BRD]]"), "see WP:BRD");
});

test("cleanSummary keeps section names and drops empty section markers", () => {
	assert.equal(cleanSummary("/* Early life */ fixed date"), "Early life: fixed date");
	assert.equal(cleanSummary("/* */"), "");
	assert.equal(cleanSummary(undefined), "");
});

test("toEdit keeps human article edits on the chosen wiki", () => {
	const result = toEdit(pageChange(), "enwiki");
	assert.deepEqual(result, {
		pageId: 7, title: "Dogs", user: "Ann", revId: 99, sha: "new", priorSha: "old", comment: "hi", time: START
	});
});

test("toEdit drops other wikis, bots, non-articles and non-edits", () => {
	assert.equal(toEdit(pageChange(), "dewiki"), null);
	assert.equal(toEdit(pageChange({ performer: { user_text: "Bot", is_bot: true } }), "enwiki"), null);
	assert.equal(toEdit(pageChange({ page: { page_id: 7, page_title: "Talk", namespace_id: 1 } }), "enwiki"), null);
	assert.equal(toEdit(pageChange({ page_change_kind: "create" }), "enwiki"), null);
});

test("an edit that restores an earlier page state counts as a revert", () => {
	const tracker = createTracker();
	assert.equal(tracker.addEdit(edit({ user: "A", priorSha: "s0", sha: "s1" })), false);
	assert.equal(tracker.addEdit(edit({ user: "B", priorSha: "s1", sha: "s0" })), true);
});

test("an edit with a revert summary counts as a revert", () => {
	const tracker = createTracker();
	assert.equal(tracker.addEdit(edit({ comment: "Undid revision 5 by A" })), true);
});

test("a page becomes a war at 3 reverts from 2 people", () => {
	const tracker = createTracker();
	tracker.addEdit(edit({ user: "A", priorSha: "s0", sha: "s1" }));
	tracker.addEdit(edit({ user: "B", priorSha: "s1", sha: "s0" }));
	tracker.addEdit(edit({ user: "A", priorSha: "s0", sha: "s1" }));
	let [page] = tracker.ranked(START);
	assert.equal(page.reverts, 2);
	assert.equal(page.isWar, false);
	tracker.addEdit(edit({ user: "B", priorSha: "s1", sha: "s0", revId: 4 }));
	[page] = tracker.ranked(START);
	assert.equal(page.reverts, 3);
	assert.equal(page.people, 2);
	assert.equal(page.isWar, true);
	assert.equal(page.lastRevert.revId, 4);
});

test("one person reverting alone is not a war", () => {
	const tracker = createTracker();
	for (let i = 0; i < 4; i++) tracker.addEdit(edit({ comment: "rv" }));
	const [page] = tracker.ranked(START);
	assert.equal(page.isWar, false);
});

test("ranked lists only pages with reverts, most reverts first", () => {
	const tracker = createTracker();
	tracker.addEdit(edit({ pageId: 1, comment: "rv" }));
	tracker.addEdit(edit({ pageId: 2, comment: "rv" }));
	tracker.addEdit(edit({ pageId: 2, comment: "rv" }));
	tracker.addEdit(edit({ pageId: 3, comment: "fixed typo" }));
	assert.deepEqual(tracker.ranked(START).map(p => p.pageId), [2, 1]);
});

test("edits older than the window drop out", () => {
	const tracker = createTracker();
	tracker.addEdit(edit({ comment: "rv" }));
	assert.equal(tracker.ranked(START + WINDOW_MS + 1).length, 0);
	assert.deepEqual(tracker.totals(), { edits: 0, reverts: 0 });
});
