import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { makeRecord } from "../../fetch/record.js";
import { parseIndex, parseSanAntonioReport, parseWeek } from "../../sources/san-antonio.js";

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
		guid: "10BD13A2-0000-C810-B6C7-D35E0650F571",
		restaurant: "CEDAR CREEK GOLF COURSE",
		address: "8250 VISTA COLINA San Antonio, TX  78255",
		date: "2026-11-25",
		score: "100"
	});
	assert.equal(inspections[4].restaurant, "HILTON HOME 2 SUITES");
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
	const record = makeRecord({ id: inspection.guid, ...inspection, result: null, ...parseSanAntonioReport(fixture("r0.txt")) });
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
