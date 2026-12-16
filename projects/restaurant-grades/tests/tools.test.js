import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pdfToText, unzipEntry, listZip, xlsxRows } from "../fetch/tools.js";

function minimalPdf(text) {
	const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
	const objects = [
		"<< /Type /Catalog /Pages 2 0 R >>",
		"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
		`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
		"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
	];
	let pdf = "%PDF-1.4\n";
	const offsets = objects.map((object, index) => {
		const offset = pdf.length;
		pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
		return offset;
	});
	const xref = pdf.length;
	pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
	pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
	return Buffer.from(pdf, "latin1");
}

function zipFolder(folder) {
	const zipPath = join(folder, "..", "out.zip");
	execFileSync("C:\\Windows\\System32\\tar.exe", ["-a", "-c", "-f", zipPath, "-C", folder, ...readdirSync(folder)]);
	return readFileSync(zipPath);
}

test("pdfToText reads text from a PDF", async () => {
	assert.match(await pdfToText(minimalPdf("Observed mice")), /Observed mice/);
});

test("pdfToText accepts raw mode without layout", async () => {
	assert.match(await pdfToText(minimalPdf("Observed mice"), { layout: false, raw: true }), /Observed mice/);
});

test("unzipEntry and listZip read a zip", async () => {
	const folder = join(mkdtempSync(join(tmpdir(), "rg-zip-")), "in");
	mkdirSync(folder);
	writeFileSync(join(folder, "a.csv"), "x;y\n1;2\n");
	const zip = zipFolder(folder);
	assert.deepEqual(await listZip(zip), ["a.csv"]);
	assert.equal((await unzipEntry(zip, "a.csv")).toString(), "x;y\n1;2\n");
});

test("xlsxRows reads shared strings, numbers and hyperlinks", async () => {
	const folder = join(mkdtempSync(join(tmpdir(), "rg-xlsx-")), "in");
	mkdirSync(join(folder, "xl", "worksheets", "_rels"), { recursive: true });
	writeFileSync(join(folder, "xl", "sharedStrings.xml"), '<sst><si><t>Name</t></si><si><t>Taco &amp; Co</t></si><si><r><t>Re</t></r><r><t>port</t></r></si></sst>');
	writeFileSync(join(folder, "xl", "worksheets", "sheet1.xml"), '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>2</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2"><v>95</v></c><c r="C2" t="inlineStr"><is><t>link</t></is></c></row></sheetData><hyperlinks><hyperlink ref="C2" r:id="rId1"/></hyperlinks></worksheet>');
	writeFileSync(join(folder, "xl", "worksheets", "_rels", "sheet1.xml.rels"), '<Relationships><Relationship Id="rId1" Target="https://example.test/r?a=1&amp;b=2" TargetMode="External"/></Relationships>');
	const rows = await xlsxRows(zipFolder(folder));
	assert.deepEqual(rows, [
		{ cells: ["Name", "", "Report"], links: ["", "", ""] },
		{ cells: ["Taco & Co", "95", "link"], links: ["", "", "https://example.test/r?a=1&b=2"] }
	]);
});

test("xlsxRows reads namespace prefixed XML with a BOM and reordered attributes", async () => {
	const folder = join(mkdtempSync(join(tmpdir(), "rg-xlsx-")), "in");
	mkdirSync(join(folder, "xl", "worksheets", "_rels"), { recursive: true });
	writeFileSync(join(folder, "xl", "sharedStrings.xml"), '<x:sst xmlns:x="urn:x"><x:si><x:t>Name</x:t></x:si><x:si><x:t>Taco &amp; Co</x:t></x:si><x:si><x:r><x:t>Re</x:t></x:r><x:r><x:t>port</x:t></x:r></x:si></x:sst>');
	writeFileSync(join(folder, "xl", "worksheets", "sheet1.xml"), '﻿<x:worksheet xmlns:x="urn:x"><x:cols><x:col min="1" max="1"/></x:cols><x:sheetData><x:row r="1"><x:c r="A1" t="s"><x:v>0</x:v></x:c><x:c r="C1" t="s"><x:v>2</x:v></x:c></x:row><x:row r="2"><x:c r="A2" t="s"><x:v>1</x:v></x:c><x:c r="B2"><x:v>95</x:v></x:c><x:c r="C2" t="inlineStr"><x:is><x:t>link</x:t></x:is></x:c></x:row></x:sheetData><x:hyperlinks><x:hyperlink ref="C2" r:id="rId1" /></x:hyperlinks></x:worksheet>');
	writeFileSync(join(folder, "xl", "worksheets", "_rels", "sheet1.xml.rels"), '﻿<Relationships><Relationship Target="https://example.test/r?a=1&amp;b=2" TargetMode="External" Id="rId1" /></Relationships>');
	const rows = await xlsxRows(zipFolder(folder));
	assert.deepEqual(rows, [
		{ cells: ["Name", "", "Report"], links: ["", "", ""] },
		{ cells: ["Taco & Co", "95", "link"], links: ["", "", "https://example.test/r?a=1&b=2"] }
	]);
});
