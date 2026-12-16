import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cities, parseListPage, parseReport } from "../../sources/washington-dc.js";

const fixture = name => readFileSync(new URL(`../fixtures/washington-dc/${name}`, import.meta.url), "utf8");

test("parseListPage reads every inspection under each permit", () => {
	const inspections = parseListPage(fixture("list.html"));
	assert.equal(inspections.length, 17);
	assert.deepEqual(inspections[0], {
		inspectionId: "1180917",
		date: "2026-04-15",
		restaurant: "Z BURGER & MAMAN JOON KABOB",
		address: "1400 IRVING ST WASHINGTON, DC 20010"
	});
	assert.equal(inspections[4].restaurant, 'Z BURGER (SIGN SAYS "PIZZA")');
	assert.equal(inspections[16].date, "2023-12-27");
	assert.ok(!inspections.some(inspection => inspection.inspectionId === "999001"));
	const skipped = new Map();
	parseListPage(fixture("list.html"), skipped);
	assert.deepEqual([...skipped], [["Grocery Store", 1]]);
});

test("parseReport reads violations, severity and notes", () => {
	assert.deepEqual(parseReport(fixture("report-1180917.html")), {
		violations: [{
			text: "There is no soap at the handwashing sink on the cook line. Person in charge added soap to the handwashing sink.",
			severity: "priority foundation"
		}],
		notes: "There is no soap at the handwashing sink on the cook line. Person in charge added soap to the handwashing sink. (Corrected On Site) Restoration Inspections - Food establishment has been restored. Violations cited at the previous inspection conducted on 04/13/2026 have been corrected. CFPM: Manager B Cert #: 00000000 Exp Date: 08/17/2027",
		result: null
	});
});

test("parseReport marks priority and core violations", () => {
	const report = parseReport(fixture("report-1169674.html"));
	assert.deepEqual(report.violations.map(violation => violation.severity), ["priority", "core"]);
	assert.ok(report.notes.includes("no thermometer"));
	assert.equal(report.violations[1].text, "There is no thermometer provided inside or outside of refrigerator salad reach in.");
	assert.ok(!report.notes.includes("DCMR"));
	assert.ok(!report.notes.includes("inquiry details"));
});

test("the city name does not repeat the state", () => {
	assert.deepEqual(cities.map(({ name, state }) => `${name}, ${state}`), ["Washington, DC"]);
});
