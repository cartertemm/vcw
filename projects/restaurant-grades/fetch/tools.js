import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const MAX_OUTPUT_BYTES = 1024 * 1024 * 1024;

async function withTempFile(buffer, name, work) {
	const folder = await mkdtemp(join(tmpdir(), "rg-tool-"));
	const path = join(folder, name);
	try {
		await writeFile(path, buffer);
		return await work(path);
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
}

export function pdfToText(buffer, { layout = true, raw = false } = {}) {
	const modes = [...(layout ? ["-layout"] : []), ...(raw ? ["-raw"] : [])];
	return withTempFile(buffer, "in.pdf", async path => (await run("pdftotext", [...modes, "-enc", "UTF-8", path, "-"], { maxBuffer: MAX_OUTPUT_BYTES })).stdout);
}

export function listZip(buffer) {
	return withTempFile(buffer, "in.zip", async path => (await run("unzip", ["-Z1", path], { maxBuffer: MAX_OUTPUT_BYTES })).stdout.split(/\r?\n/).filter(Boolean));
}

export function unzipEntry(buffer, entryName) {
	return withTempFile(buffer, "in.zip", async path => (await run("unzip", ["-p", path, entryName], { maxBuffer: MAX_OUTPUT_BYTES, encoding: "buffer" })).stdout);
}

function decodeXml(text) {
	return text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (match, code) => String.fromCharCode(Number(code))).replace(/&amp;/g, "&");
}

function textRuns(xml) {
	return [...xml.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(match => decodeXml(match[1])).join("");
}

function columnIndex(ref) {
	const letters = ref.match(/^[A-Z]+/)[0];
	return [...letters].reduce((total, letter) => total * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

export async function xlsxRows(buffer) {
	const entries = await listZip(buffer);
	const shared = entries.includes("xl/sharedStrings.xml")
		? [...(await unzipEntry(buffer, "xl/sharedStrings.xml")).toString("utf8").matchAll(/<si>([\s\S]*?)<\/si>/g)].map(match => textRuns(match[1]))
		: [];
	const sheet = (await unzipEntry(buffer, "xl/worksheets/sheet1.xml")).toString("utf8");
	const relsName = "xl/worksheets/_rels/sheet1.xml.rels";
	const rels = entries.includes(relsName) ? (await unzipEntry(buffer, relsName)).toString("utf8") : "";
	const targets = Object.fromEntries([...rels.matchAll(/<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"/g)].map(match => [match[1], decodeXml(match[2])]));
	const linkByRef = Object.fromEntries([...sheet.matchAll(/<hyperlink\b[^>]*\bref="([A-Z]+\d+)"[^>]*\br:id="([^"]+)"/g)].map(match => [match[1], targets[match[2]] ?? ""]));
	const rows = [];
	for (const rowMatch of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
		const cells = [];
		const links = [];
		for (const cell of rowMatch[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
			const ref = cell[1].match(/\br="([A-Z]+\d+)"/)[1];
			const type = cell[1].match(/\bt="([^"]+)"/)?.[1];
			const inner = cell[2] ?? "";
			const raw = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? "";
			const value = type === "s" ? shared[Number(raw)] ?? "" : type === "inlineStr" ? textRuns(inner) : decodeXml(raw);
			const index = columnIndex(ref);
			while (cells.length < index) {
				cells.push("");
				links.push("");
			}
			cells[index] = value;
			links[index] = linkByRef[ref] ?? "";
		}
		rows.push({ cells, links });
	}
	const width = rows.reduce((most, row) => Math.max(most, row.cells.length), 0);
	for (const row of rows) {
		while (row.cells.length < width) {
			row.cells.push("");
			row.links.push("");
		}
	}
	return rows;
}
