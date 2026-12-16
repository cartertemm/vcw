import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { csvObjects } from "../../fetch/csv.js";
import { VIOLATION_TEXT } from "../../sources/florida-codes.js";
import { cities, parseFloridaRow, priorYearFile, xlsxObjects } from "../../sources/florida.js";

const fixture = name => readFileSync(new URL(`../fixtures/florida/${name}`, import.meta.url), "utf8");
const csvRows = csvObjects(fixture("miami.csv"));
const PRIOR_HEADER = ["DISTRICT", "CNTY_DESC", "DBA_NAME", "LOC_ADDRESS", "LOC_CITY", "INSP_NO", "VISIT_NO", "DISPOSITION", "INSP_DATE", "V_03"];
const priorRows = [
	PRIOR_HEADER,
	["D5", "Duval", "FANCY SUSHI ASIAN FUSION", "8324 MERCHANTS WAY 1", "JACKSONVILLE", "3687957", "1", "Inspection Completed - No Further Action", "12/31/2025", "1"],
	["D3", "Hillsborough", "TACOS EL FLAKO TRUCK", "2908 W HILLSBOROUGH AVE", "TAMPA", "1331926", "1", "Emergency Order Callback Complied", "12/30/2025", "0"],
	["D4", "Lake", "MCDONALDS RESTAURANTS OF FLORIDA INC LLC", "16832 CORNER CENTER DR", "CLERMONT", "3688039", "1", "Warning Issued", "12/29/2025", "0"]
].map(cells => ({ cells, links: cells.map(() => "") }));
const xlsxRowsList = [...xlsxObjects(priorRows)];

test("has the official wording for every violation still in use", () => {
	assert.equal(VIOLATION_TEXT[1], "Approved source");
	assert.equal(VIOLATION_TEXT[35], "No presence or breeding of insects/rodents/pests; no live animals, outer openings protected from insects/pests, rodent proof.");
	assert.equal(VIOLATION_TEXT[15], undefined);
});

test("parses a Miami row", () => {
	assert.deepEqual(parseFloridaRow(csvRows[0], "Miami"), {
		id: "3710347-1",
		restaurant: "MCDONALDS REST OF FLORIDA INC",
		address: "6150 S DIXIE HWY",
		date: "07/31/2026",
		score: null,
		result: "Warning Issued",
		violations: [
			{ text: VIOLATION_TEXT[3], severity: null },
			{ text: VIOLATION_TEXT[14], severity: null },
			{ text: VIOLATION_TEXT[29], severity: null },
			{ text: VIOLATION_TEXT[31], severity: null },
			{ text: VIOLATION_TEXT[36], severity: null }
		],
		notes: ""
	});
});

test("adds a count when a violation is cited more than once", () => {
	const fields = parseFloridaRow(csvRows[1], "Miami");
	assert.ok(fields.violations.some(violation => violation.text === `${VIOLATION_TEXT[8]} (x2)`));
	assert.ok(fields.violations.every(violation => violation.severity === null));
});

test("skips other cities and other counties", () => {
	assert.equal(parseFloridaRow(csvRows[2], "Miami"), null);
	assert.equal(parseFloridaRow(csvRows[3], "Miami"), null);
});

test("reads prior year rows with their own column names", () => {
	assert.equal(xlsxRowsList.length, 3);
	const jacksonville = parseFloridaRow(xlsxRowsList[0], "Jacksonville");
	assert.equal(jacksonville.id, "3687957-1");
	assert.equal(jacksonville.restaurant, "FANCY SUSHI ASIAN FUSION");
	assert.equal(jacksonville.address, "8324 MERCHANTS WAY 1");
	assert.equal(jacksonville.date, "12/31/2025");
	assert.equal(jacksonville.result, "Inspection Completed - No Further Action");
	assert.equal(parseFloridaRow(xlsxRowsList[0], "Tampa"), null);
	assert.equal(parseFloridaRow(xlsxRowsList[2], "Tampa"), null);
	assert.equal(parseFloridaRow(xlsxRowsList[1], "Tampa").violations.length, 0);
});

test("lists three Florida cities without notes", () => {
	assert.deepEqual(cities.map(city => city.slug), ["miami", "tampa", "jacksonville"]);
	assert.ok(cities.every(city => city.state === "FL" && city.hasNotes === false));
});

test("skips a row with no business name", () => {
	assert.equal(parseFloridaRow({ ...csvRows[0], "Business (DBA-Does Business As) Name": " " }, "Miami"), null);
});

test("the prior year file is the fiscal year that holds the window start", () => {
	assert.equal(priorYearFile("2025-12-15"), "fdinspi_2526.xlsx");
	assert.equal(priorYearFile("2026-06-30"), "fdinspi_2526.xlsx");
	assert.equal(priorYearFile("2026-07-01"), "fdinspi_2627.xlsx");
});
