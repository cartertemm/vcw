import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { makeRecord } from "../../fetch/record.js";
import { parseIndex, parseSanAntonioHtmlReport, parseSanAntonioReport, parseWeek } from "../../sources/san-antonio.js";

const fixture = name => readFileSync(new URL(`../fixtures/san-antonio/${name}`, import.meta.url), "utf8");

test("parseIndex keeps xlsx links under files/assets with the week end date", () => {
	assert.deepEqual(parseIndex(fixture("index.html")), [
		{ url: "https://www.sa.gov/files/assets/main/v/1/samhd/documents/health-data-statistics/fe/2026/1129-1205.xlsx", weekEnd: "2026-12-05" },
		{ url: "https://www.sa.gov/files/assets/main/v/1/samhd/documents/health-data-statistics/fe/2026/1122-1128.xlsx", weekEnd: "2026-11-28" },
		{ url: "https://www.sa.gov/files/assets/main/v/2/samhd/documents/health-data-statistics/fe/2025/0105-0111.xlsx", weekEnd: "2025-01-11" }
	]);
});

test("parseWeek skips header rows and reads the report guid from the link", () => {
	const inspections = parseWeek(JSON.parse(fixture("week.json")));
	assert.equal(inspections.length, 5);
	assert.deepEqual(inspections[0], {
		id: "10BD13A2-0000-C810-B6C7-D35E0650F571",
		reportUrl: "https://accelainterface.sanantonio.gov/wsEHMediaRpt/api/InspRpt/%7B10BD13A2-0000-C810-B6C7-D35E0650F571%7D",
		restaurant: "CEDAR CREEK GOLF COURSE",
		address: "8250 VISTA COLINA San Antonio, TX  78255",
		date: "2026-11-25",
		score: "100"
	});
	assert.equal(inspections[4].restaurant, "HILTON HOME 2 SUITES");
});

test("parseWeek finds columns by header name in the older layout", () => {
	const inspections = parseWeek(JSON.parse(fixture("week-old.json")));
	assert.equal(inspections.length, 3);
	assert.deepEqual(inspections[0], {
		id: "4324439",
		reportUrl: "https://accelainterface.sanantonio.gov/RestaurantReports/2026/4324439.html",
		restaurant: "1ST COURSE",
		address: "22015 IH 10 W San Antonio, TX 78257",
		date: "2026-11-09",
		score: "100"
	});
});

test("parseSanAntonioHtmlReport returns nothing for a clean report", () => {
	assert.deepEqual(parseSanAntonioHtmlReport(fixture("h0.html")), { violations: [], notes: "" });
});

test("parseSanAntonioHtmlReport reads item numbers and remarks from the observations table", () => {
	const report = parseSanAntonioHtmlReport(fixture("h1.html"));
	assert.deepEqual(report.violations.map(violation => violation.text.slice(0, 30)), [
		"Proper Cold Holding temperatur",
		"Proper Hot Holding temperature",
		"Hands cleaned and properly was",
		"Person in charge present, demo",
		"Proper cooling method used; Eq",
		"Thermometers provided, accurat",
		"No Evidence of Insect contamin",
		"Physical facilities installed,",
		"Other Violations"
	]);
	assert.deepEqual(report.violations.map(violation => violation.severity), ["priority", "priority", "priority", "priority foundation", "priority foundation", "priority foundation", "core", "core", "core"]);
	assert.ok(report.notes.startsWith("Observed: Internal temperatures of multiple RTE/TCS foods such as brisket and potato salad were above 41F."));
	assert.ok(report.notes.includes("Observed heavy dust build-up on fan and wall above rice cookers."));
	assert.ok(report.notes.endsWith("Ensure all notated violations not corrected during today's routine inspection are corrected by the time of the next routine inspection. *NOTE: Owner"));
	assert.ok(!/AN INSPECTION OF YOUR|POST BOTH PAGES|placards|Proper cooling time/i.test(report.notes));
});

test("parseSanAntonioReport returns nothing for a clean report", () => {
	assert.deepEqual(parseSanAntonioReport(fixture("r0.txt")), { violations: [], notes: "" });
});

test("parseSanAntonioReport reads item numbers and remarks", () => {
	assert.deepEqual(parseSanAntonioReport(fixture("r1.txt")), {
		violations: [
			{ text: "Warewashing Facilities; installed, maintained, used/service sink or curb cleaning facility provided", severity: "priority foundation" },
			{ text: "Physical facilities installed, maintained, and clean", severity: "core" }
		],
		notes: "No detectible level of sanitizer at dish machine. Ensure adequate level of sanitizer Cleaning needed under/behind equipment. FLoor grout missing missing in areas causing accumulation of liquid/food debris. Repair damaged base board in warewashing area."
	});
});

test("parseSanAntonioReport keeps remarks that sit beside the signature block", () => {
	assert.ok(parseSanAntonioReport(fixture("r4.txt")).notes.endsWith("4-301.11 Cooling, heating, and holding capacities. Equipment"));
});

test("parseSanAntonioReport drops form boilerplate", () => {
	const report = parseSanAntonioReport(fixture("r3.txt"));
	assert.deepEqual(report.violations.map(violation => violation.severity), ["priority", "core"]);
	assert.equal(report.notes, "Food grilled chicken and sausage temped below 135F on serving line and grilled chicken, stuffing and brisket in warmer temped below 135F as well. Ensure food is being kept above 135F and food is reheated to 165F always. Clean under side of heat lamp above serving line.");
	assert.ok(!/placards|If you have any questions/i.test(parseSanAntonioReport(fixture("r2.txt")).notes));
});

test("a parsed inspection becomes a full record", () => {
	const [inspection] = parseWeek(JSON.parse(fixture("week.json")));
	const record = makeRecord({ ...inspection, result: null, ...parseSanAntonioReport(fixture("r0.txt")) });
	assert.deepEqual(record, {
		id: "10BD13A2-0000-C810-B6C7-D35E0650F571",
		restaurant: "CEDAR CREEK GOLF COURSE",
		address: "8250 VISTA COLINA San Antonio, TX 78255",
		date: "2026-11-25",
		score: 100,
		result: null,
		violations: [],
		notes: ""
	});
});
