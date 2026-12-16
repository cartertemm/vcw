import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { hasPage, inspectionIds, parseBaltimoreReport, parseDetailGrid, parseFacilityGrid, parseFormState } from "../../sources/baltimore.js";

const fixture = name => readFileSync(new URL(`../fixtures/baltimore/${name}`, import.meta.url), "utf8");
const results = fixture("results.html");
const detail = fixture("detail.html");

test("reads the hidden form fields", () => {
	assert.deepEqual(parseFormState(results), {
		__VIEWSTATE: "G86jDBJN71KNdOKCD0dOws36ADbLMvIX666D0coe",
		__VIEWSTATEGENERATOR: "CA0B0334"
	});
	assert.deepEqual(Object.keys(parseFormState(detail)), ["__VIEWSTATE", "__VIEWSTATEGENERATOR", "__EVENTVALIDATION"]);
});

test("reads every facility row with its postback target", () => {
	const rows = parseFacilityGrid(results);
	assert.equal(rows.length, 20);
	assert.deepEqual(rows[0], { target: "ctl00$MainContent$GridViewPortal$ctl02$lbllink", restaurant: "16TH POLE (SEASONAL)", address: "5201 PARK HEIGHTS AVE" });
	assert.deepEqual(rows[2], { target: "ctl00$MainContent$GridViewPortal$ctl04$lbllink", restaurant: "2AM PROJECT", address: "7000 REISTERSTOWN RD" });
});

test("knows which result pages exist", () => {
	assert.equal(hasPage(results, "ctl00$MainContent$GridViewPortal", 2), true);
	assert.equal(hasPage(results, "ctl00$MainContent$GridViewPortal", 11), false);
});

test("reads each inspection with its own name and address on the detail page", () => {
	const rows = parseDetailGrid(detail);
	assert.equal(rows.length, 19);
	assert.deepEqual(rows[0], { target: "ctl00$MainContent$GridViewReport$ctl02$LinkButtonID", date: "2026-10-23", restaurant: "2AM PROJECT", address: "2018 N CHARLES ST" });
	assert.deepEqual(rows[1], { target: "ctl00$MainContent$GridViewReport$ctl03$LinkButtonID", date: "2026-08-21", restaurant: "2AM PROJECT", address: "2339 FREDERICK AVE" });
	assert.equal(rows[18].date, "2024-01-16");
	assert.equal(hasPage(detail, "ctl00$MainContent$GridViewReport", 2), false);
});

test("numbers same-day inspections at one address in list order", () => {
	const ids = inspectionIds(parseDetailGrid(detail));
	assert.deepEqual(ids.slice(2, 6), [
		"2AM PROJECT|7000 REISTERSTOWN RD|2026-03-25",
		"2AM PROJECT|2018 N CHARLES ST|2026-02-27",
		"2AM PROJECT|2018 N CHARLES ST|2026-02-27|2",
		"2AM PROJECT|2018 N CHARLES ST|2026-02-26"
	]);
	assert.equal(new Set(ids).size, ids.length);
});

test("keeps counting repeats across detail pages", () => {
	const counts = new Map();
	const row = { restaurant: "A", address: "1 MAIN ST", date: "2026-01-01" };
	assert.deepEqual([...inspectionIds([row], counts), ...inspectionIds([row], counts)], ["A|1 MAIN ST|2026-01-01", "A|1 MAIN ST|2026-01-01|2"]);
});

test("splits the report into violations and inspector notes", () => {
	const report = parseBaltimoreReport(fixture("report.txt"));
	assert.equal(report.violations.length, 13);
	assert.deepEqual(report.violations[0], {
		text: "The person-in-charge shall ensure that when storing and holding food, containers of food are stored off the floor and in a manner that will protect from splash and other contamination",
		severity: null
	});
	assert.equal(report.violations[12].text, "The person-in-charge shall ensure that a wall, ceiling, door, window, skylight, and similar closure is kept in good repair");
	assert.match(report.notes, /^OBSERVED BOXES OF FOOD ON FLOOR OF WALK IN FREEZER\. OBSERVED UNCOVERED GROUND BEEF IN WALK IN REFRIGERATOR OBSERVED FLY TRAPS OVER FOOD PREPERATION COUNTER IN BACK\. /);
	assert.match(report.notes, / NO PAPERTOWELS AT HAND SINK NEXT TO THREE COMPARTMENT SINK\. ADDING PAPERTOWELS TO HANDSINK /);
	assert.match(report.notes, /OBSERVED MISSING CEILING TILES OVER THE WALK IN UNITS\.$/);
	assert.doesNotMatch(report.notes, /YES NO|Health Code|\d{2} /);
});

test("keeps inspector text that has no OBSERVED prefix", () => {
	const rule = "The person-in-charge shall ensure that ";
	assert.deepEqual(parseBaltimoreReport(fixture("report2.txt")), {
		violations: [
			"when storing and holding food, food is not to be stored in locker rooms, toilet rooms, dressing rooms, garbage rooms, or mechanical rooms",
			"single service articles are handled and dispensed in a manner that prevents contamination of surfaces that come into contact with food or the mouth of the user",
			"flatware is stored in containers designed to present the handle to the employee or customer",
			"cutting blocks, bakers tables, and similar wood food contact surfaces are made from hard maple or another mater that is nontoxic, smooth and free of cracks, crevices, and open seams",
			"a floor and floor covering is kept clean",
			"a wall, ceiling, door, window, skylight, and similar closure is kept in good repair"
		].map(text => ({ text: rule + text, severity: null })),
		notes: "DRY STORAGE CONTAINER STORE CLOSE TO HAND WASHING SINK DRY STORAGE CONTAINER STORE CLOSE TO HAND WASHING SINK. OBSERVED SINGLE SERVICE CONTAINER WITH OPEN END UP. OBSERVED CONTAINER WITHOUT SCOOP INSIDE DRY STORAGE. CUTTING BOARD IS NOT FREE FROM CUTS. OBSERVED BUILD UP AT THE CORNER BEHIND LOW FRIDGE IN THE KITCHEN. NEEDS TO BE CLEANED. OBSERVED BROKEN CEILING TILE."
	});
});

test("leaves out paragraphs that cite no rule", () => {
	const text = "OBSERVATIONS AND CORRECTIVE ACTIONS\n   Complaint Details : COMPLAINANT STATES TRASH IS PILING UP. Corrected On Site: []\n   The person-in-charge shall clean [10.15.03.21A(1)]. Dirty floor OBSERVED GREASE ON FLOOR. Corrected On Site: []\n";
	assert.deepEqual(parseBaltimoreReport(text), {
		violations: [{ text: "The person-in-charge shall clean", severity: null }],
		notes: "COMPLAINANT STATES TRASH IS PILING UP. OBSERVED GREASE ON FLOOR."
	});
});

test("removes email addresses from notes and violations", () => {
	const text = "OBSERVATIONS AND CORRECTIVE ACTIONS\n   The person-in-charge shall keep records for staff@baltimorecity.gov [10.15.03.22]. OBSERVED NO PEST CONTROL RECORD. SEND TO INSPECTOR.A@EXAMPLE.GOV WITHIN 7 DAYS. Corrected On Site: []\n";
	assert.deepEqual(parseBaltimoreReport(text), {
		violations: [{ text: "The person-in-charge shall keep records for", severity: null }],
		notes: "OBSERVED NO PEST CONTROL RECORD. SEND TO WITHIN 7 DAYS."
	});
});

test("a report with no observations has no violations or notes", () => {
	assert.deepEqual(parseBaltimoreReport("BALTIMORE CITY HEALTH DEPARTMENT\nFood Service Facility Inspection Report\n"), { violations: [], notes: "" });
});
