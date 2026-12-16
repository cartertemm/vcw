import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { sentenceCase } from "./fetch/record.js";

const PROJECT_DIR = fileURLToPath(new URL(".", import.meta.url));
const STRING_FIELDS = ["slug", "name", "state", "from", "to", "short", "summary"];
const COUNT_FIELDS = ["inspections", "restaurants", "violations"];
const NOTE_FIELDS = ["restaurant", "date", "note"];
const RESTAURANT_FIELDS = ["restaurant", "address", "inspections", "why"];

function fail(fileName, message) {
	throw new Error(`${fileName}: ${message}`);
}

function checkList(list, fields, fileName, name) {
	if (!Array.isArray(list) || list.length === 0) fail(fileName, `${name} must be a non-empty list`);
	list.forEach((item, index) => {
		for (const field of fields) if (item[field] === undefined || item[field] === "") fail(fileName, `${name}[${index}] is missing ${field}`);
	});
}

export function checkCity(city, fileName) {
	for (const field of STRING_FIELDS) if (typeof city[field] !== "string" || !city[field]) fail(fileName, `${field} must be a non-empty string`);
	for (const field of COUNT_FIELDS) if (!Number.isInteger(city[field]) || city[field] < 0) fail(fileName, `${field} must be a whole number`);
	if (typeof city.hasNotes !== "boolean") fail(fileName, "hasNotes must be true or false");
	if (!(city.pestShare >= 0 && city.pestShare <= 1)) fail(fileName, "pestShare must be between 0 and 1");
	if (!Number.isInteger(city.score) || city.score < 0 || city.score > 100) fail(fileName, "score must be a whole number from 0 to 100");
	checkList(city.worstNotes, NOTE_FIELDS, fileName, "worstNotes");
	checkList(city.worstRestaurants, RESTAURANT_FIELDS, fileName, "worstRestaurants");
}

export function buildGrades(cities) {
	return cities
		.map(city => ({ ...city, worstNotes: city.worstNotes.map(item => ({ ...item, note: sentenceCase(item.note) })) }))
		.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

export function toScript(grades) {
	return `window.GRADES = ${JSON.stringify(grades, null, "\t")};\n`;
}

async function main() {
	const dataDir = join(PROJECT_DIR, process.argv[2] ?? "data");
	const files = (await readdir(dataDir)).filter(file => file.endsWith(".json"));
	const cities = [];
	for (const file of files) {
		const city = JSON.parse(await readFile(join(dataDir, file), "utf8"));
		checkCity(city, file);
		cities.push(city);
	}
	await writeFile(join(PROJECT_DIR, "data.js"), toScript(buildGrades(cities)));
	console.log(`Wrote data.js with ${cities.length} cities.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
