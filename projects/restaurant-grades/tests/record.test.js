import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeRecord, toIsoDate, sentenceCase, cleanText, readIds, toUsDate } from "../fetch/record.js";

test("toIsoDate reads the formats sources use", () => {
	assert.equal(toIsoDate("2026-03-04T00:00:00.000"), "2026-03-04");
	assert.equal(toIsoDate("3/4/2026"), "2026-03-04");
	assert.equal(toIsoDate("03/04/2026 10:15 AM"), "2026-03-04");
	assert.equal(toIsoDate("20260304"), "2026-03-04");
	assert.equal(toIsoDate(Date.UTC(2026, 2, 4)), "2026-03-04");
	assert.equal(toIsoDate(""), null);
	assert.equal(toIsoDate("not a date"), null);
});

test("cleanText collapses space and handles empty values", () => {
	assert.equal(cleanText("  a \n\t b  "), "a b");
	assert.equal(cleanText(null), "");
	assert.equal(cleanText(undefined), "");
	assert.equal(cleanText(42), "42");
});

test("sentenceCase only changes all caps text", () => {
	assert.equal(sentenceCase("OBSERVED MICE. CLEAN IT UP! NOW"), "Observed mice. Clean it up! Now");
	assert.equal(sentenceCase("Observed MICE in the back"), "Observed MICE in the back");
	assert.equal(sentenceCase(""), "");
});

test("makeRecord fills defaults and cleans fields", () => {
	const record = makeRecord({
		id: 7,
		restaurant: "  Taco   Palace ",
		date: "3/4/2026",
		violations: [{ text: " Cold  holding ", severity: "PRIORITY" }, { text: "" }],
		notes: "  hot\nsauce "
	});
	assert.deepEqual(record, {
		id: "7",
		restaurant: "Taco Palace",
		address: null,
		date: "2026-03-04",
		score: null,
		result: null,
		violations: [{ text: "Cold holding", severity: "priority" }],
		notes: "hot sauce"
	});
});

test("makeRecord keeps numeric scores and drops bad ones", () => {
	assert.equal(makeRecord({ id: 1, restaurant: "A", date: "2026-01-01", score: "88" }).score, 88);
	assert.equal(makeRecord({ id: 1, restaurant: "A", date: "2026-01-01", score: "n/a" }).score, null);
});

test("makeRecord throws on missing fields", () => {
	assert.throws(() => makeRecord({ restaurant: "A", date: "2026-01-01" }), /id/);
	assert.throws(() => makeRecord({ id: 1, date: "2026-01-01" }), /restaurant/);
	assert.throws(() => makeRecord({ id: 1, restaurant: "A", date: "soon" }), /date/);
});

test("readIds reads ids and skips a broken last line", async () => {
	const dir = await mkdtemp(join(tmpdir(), "rg-"));
	const path = join(dir, "x.jsonl");
	await writeFile(path, '{"id":"a"}\n{"id":"b"}\n{"id":"c');
	assert.deepEqual([...await readIds(path)], ["a", "b"]);
	assert.equal((await readIds(join(dir, "missing.jsonl"))).size, 0);
});

test("toUsDate turns an ISO date into M/D/YYYY with zero padding kept", () => {
	assert.equal(toUsDate("2026-03-04"), "03/04/2026");
});
