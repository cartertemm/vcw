import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fetchCity, parseFacilityPage, parseInspectionPage, parseSearch } from "../../sources/milwaukee.js";

const read = name => readFileSync(new URL(`../fixtures/milwaukee/${name}`, import.meta.url), "utf8");

test("parses search results", () => {
	const facilities = parseSearch(JSON.parse(read("search.json")));
	assert.equal(facilities.length, 8);
	assert.deepEqual(facilities[0], {
		unid: "E355497582C01FDD862580A6005EA2BF",
		name: "ABC BEER & LIQUOR DEPOT",
		address: "2816 W FOND DU LAC AVE",
		postalCode: "53210",
		facilityId: "MOTR-AHJN84",
		subType: "Retail Food - Not Serving Meals, CS"
	});
});

test("parses the inspection list of a facility page", () => {
	const inspections = parseFacilityPage(read("facility.html"));
	assert.equal(inspections.length, 9);
	assert.deepEqual(inspections[1], { inspectionId: "4969AAFA4E95050D86258E2600552DB8", date: "2026-06-30" });
	assert.equal(inspections[8].date, "2024-05-21");
});

test("parses an inspection with an observed violation", () => {
	assert.deepEqual(parseInspectionPage(read("inspection-violation.html")), {
		violations: [{ text: "Food contact surfaces - soiled", severity: "priority foundation" }],
		notes: "Behind the top door of the ice machine located in the basement, the interior of the ice machine is visibly soiled.",
		result: "Re-inspection required"
	});
});

test("parses an inspection with a corrected violation", () => {
	const parsed = parseInspectionPage(read("inspection-corrected.html"));
	assert.equal(parsed.violations.length, 1);
	assert.equal(parsed.result, null);
	assert.match(parsed.notes, /ice machine/);
});

test("keeps every Observation of a violation", () => {
	const second = '<div><span class="label label-primary">Observation:</span>&nbsp;&nbsp;<span id="second">The ice scoop is stored on top of the machine.</span></div>';
	const html = read("inspection-violation.html").replace('<div style="padding-top:15px;">', `${second}<div style="padding-top:15px;">`);
	assert.equal(parseInspectionPage(html).notes, "Behind the top door of the ice machine located in the basement, the interior of the ice machine is visibly soiled. The ice scoop is stored on top of the machine.");
});

test("fetchCity throws instead of writing a record when an inspection page fails", async () => {
	const response = (body, status) => ({ ok: status === 200, status, text: () => body, json: () => JSON.parse(body) });
	const http = {
		request: async url => {
			if (url.includes("searchFacilities")) return response(url.includes("query=aa&") ? read("search.json") : "[]", 200);
			if (url.includes("formFacility.xsp")) return response(read("facility.html"), 200);
			return response("<html>Server error</html>", 500);
		}
	};
	const written = [];
	await assert.rejects(
		fetchCity("milwaukee", { since: "2020-01-01", http, write: record => written.push(record), has: () => false, log: () => {} }),
		/returned 500/
	);
	assert.deepEqual(written, []);
});
