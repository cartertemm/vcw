import { readFile } from "node:fs/promises";

export function cleanText(value) {
	if (value === null || value === undefined) return "";
	return String(value).replace(/\s+/g, " ").trim();
}

export function toIsoDate(value) {
	if (value === null || value === undefined || value === "") return null;
	if (typeof value === "number") return new Date(value).toISOString().slice(0, 10);
	const text = String(value).trim();
	const us = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
	if (us) return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
	const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
	if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
	const compact = text.match(/^(\d{4})(\d{2})(\d{2})$/);
	if (compact) return `${compact[1]}-${compact[2]}-${compact[3]}`;
	const parsed = new Date(text);
	return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

export function toUsDate(isoDate) {
	const [year, month, day] = isoDate.split("-");
	return `${month}/${day}/${year}`;
}

export function sentenceCase(text) {
	if (!text || /[a-z]/.test(text)) return text;
	return text.toLowerCase().replace(/(^\s*|[.!?]\s+)([a-z])/g, (match, before, letter) => before + letter.toUpperCase());
}

function toScore(value) {
	if (value === null || value === undefined || value === "") return null;
	const number = Number(value);
	return Number.isFinite(number) ? number : null;
}

export function makeRecord(fields) {
	const id = cleanText(fields.id);
	const restaurant = cleanText(fields.restaurant);
	const date = toIsoDate(fields.date);
	if (!id) throw new Error("record is missing id");
	if (!restaurant) throw new Error(`record ${id} is missing restaurant`);
	if (!date) throw new Error(`record ${id} has no readable date: ${fields.date}`);
	return {
		id,
		restaurant,
		address: cleanText(fields.address) || null,
		date,
		score: toScore(fields.score),
		result: cleanText(fields.result) || null,
		violations: (fields.violations ?? [])
			.map(violation => ({ text: cleanText(violation.text), severity: cleanText(violation.severity).toLowerCase() || null }))
			.filter(violation => violation.text),
		notes: cleanText(fields.notes)
	};
}

export async function readIds(path) {
	const text = await readFile(path, "utf8").catch(() => "");
	const ids = new Set();
	for (const line of text.split("\n")) {
		if (!line) continue;
		try {
			ids.add(JSON.parse(line).id);
		} catch {
		}
	}
	return ids;
}
