import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseAutoComplete, parseGetAll, parseOkcReport, parseToken } from "../../sources/oklahoma-city.js";

const fixture = name => readFileSync(new URL(`../fixtures/oklahoma-city/${name}`, import.meta.url), "utf8");

test("parseToken reads the antiforgery token", () => {
	const token = parseToken(fixture("index.html"));
	assert.match(token, /^CfDJ8/);
	assert.ok(token.length > 100);
});

test("parseAutoComplete splits label into name and address", () => {
	const places = parseAutoComplete(JSON.parse(fixture("autocomplete.json")));
	assert.equal(places.length, 6);
	assert.deepEqual(places[2], { estId: "327", restaurant: "ALDI #14", address: "13301 N PENN" });
});

test("parseGetAll lists inspections with iso dates", () => {
	const inspections = parseGetAll(JSON.parse(fixture("getall.json")));
	assert.equal(inspections.length, 14);
	assert.deepEqual(inspections[0], { id: "830", date: "2018-08-02", purpose: "Routine" });
});

test("parseOkcReport reads a 2026 report", () => {
	assert.deepEqual(parseOkcReport(fixture("report-2026.txt")), {
		violations: [
			{ text: "Expi red l i cense", severity: "priority" },
			{ text: "hand soap empty i n bathroom. (PIC repl aced empty bottl e wi th new bottl e of soap)", severity: "priority" }
		],
		notes: "Expi red l i cense hand soap empty i n bathroom. (PIC repl aced empty bottl e wi th new bottl e of soap) D iscussed products overfilling and not being cooled properly.",
		result: "Follow-up needed"
	});
});

test("parseOkcReport reads core items and joins comments", () => {
	const report = parseOkcReport(fixture("report-2018.txt"));
	assert.equal(report.violations.length, 9);
	assert.deepEqual(report.violations[1], { text: "No thermometer to check i nternal temperatures of foods, j ust a surface temperature thermometer.", severity: "priority" });
	assert.deepEqual(report.violations[8], { text: "Lint build up on light fixtures", severity: "core" });
	assert.ok(report.notes.endsWith("Recheck 8/6"));
	assert.ok(!report.notes.includes("08/06/2018"));
});

test("parseOkcReport handles a report with no violations", () => {
	const text = "Fol l ow-Up: No\n Obse rv ations And Corre ctiv e Action\nItem Number   Violations cited must be corrected\nPPM Val ue :\n Ge ne ral Comme nts:\n\n RS/RPS#: 1";
	assert.deepEqual(parseOkcReport(text), { violations: [], notes: "", result: "No follow-up" });
});
