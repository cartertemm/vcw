import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCity, windowStart } from "../fetch.js";

const city = { slug: "testville", name: "Testville", state: "TX", hasNotes: true };

function source(records) {
	return {
		fetchCity: async (slug, { write, has }) => {
			for (const record of records) if (!has(String(record.id))) write(record);
		}
	};
}

const lines = async path => (await readFile(path, "utf8")).trim().split("\n").map(line => JSON.parse(line));

test("windowStart is 365 days back", () => {
	assert.equal(windowStart(new Date("2026-12-15T12:00:00Z")), "2025-12-15");
});

test("runCity writes new records in the window and marks the city done", async () => {
	const rawDir = await mkdtemp(join(tmpdir(), "rg-raw-"));
	const result = await runCity({
		source: source([
			{ id: 1, restaurant: "A", date: "2026-05-01" },
			{ id: 2, restaurant: "B", date: "2020-01-01" },
			{ id: 1, restaurant: "A again", date: "2026-05-01" },
			{ id: 3, restaurant: "C", date: "2026-02-01" }
		]),
		city, rawDir, since: "2025-12-15", http: {}
	});
	assert.deepEqual(result, { slug: "testville", status: "done", badRecords: 0, count: 2, from: "2026-02-01", to: "2026-05-01" });
	assert.deepEqual((await lines(join(rawDir, "testville.jsonl"))).map(record => record.id), ["1", "3"]);
	await access(join(rawDir, "testville.done"));
});

test("runCity skips a done city unless forced, and resumes without duplicates", async () => {
	const rawDir = await mkdtemp(join(tmpdir(), "rg-raw-"));
	await writeFile(join(rawDir, "testville.jsonl"), JSON.stringify({ id: "1", date: "2026-05-01" }) + "\n");
	const records = [{ id: 1, restaurant: "A", date: "2026-05-01" }, { id: 2, restaurant: "B", date: "2026-06-01" }];
	const first = await runCity({ source: source(records), city, rawDir, since: "2025-12-15", http: {} });
	assert.equal(first.count, 2);
	const second = await runCity({ source: source(records), city, rawDir, since: "2025-12-15", http: {} });
	assert.equal(second.status, "skipped");
	const forced = await runCity({ source: source(records), city, rawDir, since: "2025-12-15", http: {}, force: true });
	assert.equal(forced.count, 2);
});

test("runCity reports a failure with the reason and no done file", async () => {
	const rawDir = await mkdtemp(join(tmpdir(), "rg-raw-"));
	const broken = { fetchCity: async () => { throw new Error("403 from x"); } };
	const result = await runCity({ source: broken, city, rawDir, since: "2025-12-15", http: {} });
	assert.equal(result.status, "failed");
	assert.match(result.reason, /403/);
	await assert.rejects(access(join(rawDir, "testville.done")));
});

test("runCity skips and counts bad records and still finishes", async () => {
	const rawDir = await mkdtemp(join(tmpdir(), "rg-raw-"));
	const result = await runCity({
		source: source([
			{ id: 1, restaurant: "A", date: "2026-05-01" },
			{ id: 2, restaurant: "", date: "2026-05-02" },
			{ id: 3, restaurant: "C", date: "not a date" },
			{ id: 4, restaurant: "D", date: "2026-06-01" }
		]),
		city, rawDir, since: "2025-12-15", http: {}
	});
	assert.equal(result.status, "done");
	assert.equal(result.badRecords, 2);
	assert.deepEqual((await lines(join(rawDir, "testville.jsonl"))).map(record => record.id), ["1", "4"]);
});

test("runCity summary skips a torn jsonl line", async () => {
	const rawDir = await mkdtemp(join(tmpdir(), "rg-raw-"));
	await writeFile(join(rawDir, "testville.jsonl"), JSON.stringify({ id: "1", date: "2026-05-01" }) + "\n{\"id\": \"2\", \"da");
	await writeFile(join(rawDir, "testville.done"), "");
	const result = await runCity({ source: source([]), city, rawDir, since: "2025-12-15", http: {} });
	assert.deepEqual(result, { slug: "testville", status: "skipped", count: 1, from: "2026-05-01", to: "2026-05-01" });
});
