import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { facilityRecords, parseFacilityPage, parseSearchPage, parseZips } from "../../sources/philadelphia.js";

const load = name => readFileSync(new URL(`../fixtures/philadelphia/${name}`, import.meta.url), "utf8");

test("reads the total and every facility from a search page", () => {
	assert.deepEqual(parseSearchPage(load("search.html")), {
		total: 100,
		facilities: [
			{ facilityId: "FACD3A28-B24E-1802-6F5291C26A1BF60F", restaurant: "1-900-Rittenhouse", address: "229 S 20th ST 1957 Locust St. Space B, Philadelphia, PA 19103" },
			{ facilityId: "1CFC0839-3614-4CB2-9750-6C4E573200FA", restaurant: "18th & Walnut Newstand Co.", address: "137 S 18th ST Newsstand, Philadelphia, PA 19103" },
			{ facilityId: "7F61E2AA-092E-4D87-BFE8-4DC2A8F17597", restaurant: "20th Street Pizza", address: "108 S 20th ST, Philadelphia, PA 19103" }
		]
	});
});

test("lists inspections of the facility and skips blank ones", () => {
	const inspections = parseFacilityPage(load("facility.html"));
	assert.deepEqual(inspections.map(({ inspectionId, date, restaurant }) => ({ inspectionId, date, restaurant })), [
		{ inspectionId: "3E8C58E0-9EEB-EEC1-C9F07A1C846397BF", date: "2026-11-12", restaurant: "2401 Walnut Restaurant and Bar" },
		{ inspectionId: "1380B8A0-AAEE-CE13-0E52F526305F3D99", date: "2025-04-14", restaurant: "Spread Bagelry" }
	]);
});

test("keeps every inspection on a facility page under its own name", () => {
	const facility = { facilityId: "X", restaurant: "2401 Walnut", address: "2401 Walnut St STE 300, Philadelphia, PA 19103" };
	const records = facilityRecords(load("facility.html"), facility);
	assert.deepEqual(records.map(({ id, restaurant, address }) => ({ id, restaurant, address })), [
		{ id: "3E8C58E0-9EEB-EEC1-C9F07A1C846397BF", restaurant: "2401 Walnut Restaurant and Bar", address: facility.address },
		{ id: "1380B8A0-AAEE-CE13-0E52F526305F3D99", restaurant: "Spread Bagelry", address: facility.address }
	]);
	assert.equal(records[1].violations.length, 7);
	assert.equal(records[1].score, null);
});

test("falls back to the search name when an inspection has none", () => {
	const html = load("facility.html").replace("<b>Spread Bagelry</b>", "<b></b>");
	assert.equal(facilityRecords(html, { restaurant: "Search Name", address: null })[1].restaurant, "Search Name");
});

test("reads violations and notes of an inspection", () => {
	const [first] = parseFacilityPage(load("facility.html"));
	assert.deepEqual(first.violations, [{ text: "Code 45", severity: null }, { text: "Code 54", severity: null }]);
	assert.equal(first.notes, "prep sync on Frontline prep area observed with basin that is not 10 inches deep - inoperative cold hold unit observed in the rear of food prep area One burnt out light and exhausted hood observed - One dim light exhaust hood observed");
	assert.equal(first.result, null);
});

test("keeps only 191xx zips from the home page", () => {
	const html = '<select name="zc"><option value="">Any</option><option value="07083" >07083</option><option value="19103" >19103</option><option value="19104" >19104</option><option value="19401" >19401</option></select>';
	assert.deepEqual(parseZips(html), ["19103", "19104"]);
});
