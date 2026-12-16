import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { TEST_ESTABLISHMENT, parseEstablishmentPage, parseInspectionPage, parseSearch, splitTerms } from "../../sources/kansas-city.js";

const fixture = name => readFileSync(new URL(`../fixtures/kansas-city/${name}.html`, import.meta.url), "utf8");

test("reads the count and establishment ids from a search", () => {
	assert.deepEqual(parseSearch(fixture("search")), {
		count: 12,
		establishmentIds: ["B94632CF24C504FA86258ABB007768B3", "F189970F569FB7EE86258C99004EEE44", "017BFA71CAEEEB1186258E12007941BF"]
	});
});

test("reads zero from a search with no results", () => {
	assert.deepEqual(parseSearch("<h4>No documents found</h4>"), { count: 0, establishmentIds: [] });
});

test("reads inspections from an establishment page", () => {
	assert.deepEqual(parseEstablishmentPage(fixture("establishment")), {
		inspections: [
			{ unid: "C93E9D2F7D1CC08586258E8F006E381E", date: "2026-10-13" },
			{ unid: "D05A7066163AADF286258E8900502C37", date: "2026-10-07" },
			{ unid: "245CF83EFEF9075C86258E85006EB182", date: "2026-10-03" },
			{ unid: "E068E0567D7F686786258E730070A9D9", date: "2026-09-15" }
		]
	});
});

test("reads a whole inspection page", () => {
	assert.deepEqual(parseInspectionPage(fixture("detail-one")), {
		restaurant: "Apple Market",
		address: "4300 Blue Ridge Blvd Kansas City MO 64133",
		violations: [{
			text: "RTE TCS, Disposition - Ready-to-Eat, Time/Temperature Control for Safety Food was not discarded in accordance with the Food Code.",
			severity: "critical"
		}],
		notes: "Observed 3 packs of St. Louis style ribs and 5 packs of spare ribs stored in the meat cooler to be held past sell by date."
	});
});

test("reads critical and non critical violations and drops the boilerplate", () => {
	const fields = parseInspectionPage(fixture("detail-mixed"));
	assert.deepEqual(fields.violations.map(violation => violation.severity), ["critical", "non-critical", "critical", "critical", "critical"]);
	assert.equal(fields.violations[1].text, "Food storage containers not identified with common name of food");
	assert.match(fields.notes, /^Observed no paper towels on hand washing sink in front of 3 compartment sink\. Person in charge supplied paper towels at time of inspection\. Observed 2 unlabeled sugar containers/);
	assert.doesNotMatch(fields.notes, /\*\*\*/);
});

test("reads an inspection with no violations", () => {
	const fields = parseInspectionPage(fixture("detail-clean"));
	assert.equal(fields.restaurant, "Apple Market");
	assert.deepEqual(fields.violations, []);
	assert.equal(fields.notes, "");
});

test("splits a term into two character prefixes", () => {
	const terms = splitTerms("a*");
	assert.equal(terms.length, 36);
	assert.deepEqual([terms[0], terms[25], terms[26], terms[35]], ["aa*", "az*", "a0*", "a9*"]);
	assert.equal(splitTerms("ap*")[0], "apa*");
});

test("matches the site test record", () => {
	assert.ok(TEST_ESTABLISHMENT.test("A test - Pauls test"));
});
