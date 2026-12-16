import { createWriteStream } from "node:fs";
import { access, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHttp } from "./fetch/http.js";
import { makeRecord, readIds } from "./fetch/record.js";

const PROJECT_DIR = fileURLToPath(new URL(".", import.meta.url));
const RAW_DIR = join(PROJECT_DIR, "raw");
const SOURCES_DIR = join(PROJECT_DIR, "sources");
const WINDOW_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;
const BAD_RECORD_LOG_LIMIT = 5;

export function windowStart(today) {
	return new Date(today.getTime() - WINDOW_DAYS * DAY_MS).toISOString().slice(0, 10);
}

async function exists(path) {
	return access(path).then(() => true, () => false);
}

async function summarize(path) {
	const text = await readFile(path, "utf8").catch(() => "");
	const dates = [];
	for (const line of text.split("\n")) {
		if (!line) continue;
		try {
			dates.push(JSON.parse(line).date);
		} catch {
		}
	}
	dates.sort();
	return { count: dates.length, from: dates[0] ?? null, to: dates.at(-1) ?? null };
}

export async function runCity({ source, city, rawDir, since, http, force = false }) {
	const jsonlPath = join(rawDir, `${city.slug}.jsonl`);
	const donePath = join(rawDir, `${city.slug}.done`);
	if (!force && await exists(donePath)) return { slug: city.slug, status: "skipped", ...await summarize(jsonlPath) };
	await mkdir(rawDir, { recursive: true });
	const ids = await readIds(jsonlPath);
	const stream = createWriteStream(jsonlPath, { flags: "a" });
	const log = message => console.log(`[${city.slug}] ${message}`);
	let badRecords = 0;
	const write = fields => {
		let record;
		try {
			record = makeRecord(fields);
		} catch (error) {
			badRecords++;
			if (badRecords <= BAD_RECORD_LOG_LIMIT) log(`skipped bad record: ${error.message}`);
			return;
		}
		if (record.date < since || ids.has(record.id)) return;
		ids.add(record.id);
		stream.write(JSON.stringify(record) + "\n");
	};
	try {
		await source.fetchCity(city.slug, { since, http, write, has: id => ids.has(String(id)), log });
		await new Promise(resolve => stream.end(resolve));
		await writeFile(donePath, new Date().toISOString());
		return { slug: city.slug, status: "done", badRecords, ...await summarize(jsonlPath) };
	} catch (error) {
		await new Promise(resolve => stream.end(resolve));
		return { slug: city.slug, status: "failed", reason: error.message, badRecords, ...await summarize(jsonlPath) };
	}
}

async function loadCities() {
	const files = (await readdir(SOURCES_DIR)).filter(file => file.endsWith(".js"));
	const entries = [];
	for (const file of files) {
		const source = await import(pathToFileURL(join(SOURCES_DIR, file)).href);
		for (const city of source.cities ?? []) entries.push({ source, city });
	}
	return entries;
}

async function main() {
	const args = process.argv.slice(2);
	const wanted = args.filter(arg => !arg.startsWith("--"));
	if (args.includes("--fresh")) await rm(RAW_DIR, { recursive: true, force: true });
	const all = await loadCities();
	const unknown = wanted.filter(slug => !all.some(entry => entry.city.slug === slug));
	if (unknown.length) throw new Error(`Unknown city: ${unknown.join(", ")}. Known: ${all.map(entry => entry.city.slug).join(", ")}`);
	const chosen = wanted.length ? all.filter(entry => wanted.includes(entry.city.slug)) : all;
	const since = windowStart(new Date());
	const gapArg = args.find(arg => arg.startsWith("--gap="));
	const http = createHttp({ cacheDir: join(RAW_DIR, "cache"), ...(gapArg && { minGapMs: Number(gapArg.slice("--gap=".length)) * 1000 }) });
	console.log(`Fetching ${chosen.length} cities, inspections since ${since}.`);
	const results = await Promise.all(chosen.map(({ source, city }) => runCity({ source, city, rawDir: RAW_DIR, since, http, force: wanted.length > 0 })));
	for (const result of results) {
		const range = result.count ? `${result.from} to ${result.to}` : "no rows";
		console.log(`${result.slug.padEnd(16)} ${result.status.padEnd(8)} ${String(result.count).padStart(7)} inspections, ${range}${result.badRecords ? `, skipped ${result.badRecords} bad records` : ""}${result.reason ? `. ${result.reason}` : ""}`);
	}
	if (results.some(result => result.status === "failed")) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
