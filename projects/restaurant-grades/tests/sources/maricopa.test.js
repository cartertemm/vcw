import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { cities, fetchCity, parseInspectionPage, parsePermitPage, parseSearch } from "../../sources/maricopa.js";

const fixture = name => readFileSync(new URL(`../fixtures/maricopa/${name}`, import.meta.url), "utf8");
const permit = { permitId: "FD-00298", businessName: "Circle K", address: "410 N CENTER ST MESA AZ 85201", inspectionId: "INSP-018986-2026" };

test("exports phoenix and mesa", () => {
	assert.deepEqual(cities.map(city => city.slug), ["phoenix", "mesa"]);
});

test("parseSearch keeps food permits only", () => {
	const permits = parseSearch(JSON.parse(fixture("search.json")));
	assert.equal(permits.length, 4);
	assert.deepEqual(permits[0], {
		permitId: "FD-00029",
		permitType: "Food Establishment - Eating & Drinking",
		businessName: "Mesa Convention Center",
		address: "263 N CENTER ST MESA AZ 85201"
	});
	assert.ok(permits.every(item => item.permitType.startsWith("Food Establishment")));
});

test("parsePermitPage lists inspection ids and dates", () => {
	const inspections = parsePermitPage(fixture("permit.html"));
	assert.equal(inspections.length, 6);
	assert.deepEqual(inspections[0], { inspectionId: "INSP-018986-2026", date: "7/2/2026" });
	assert.deepEqual(inspections[5], { inspectionId: "5652899-MCESD", date: "2/16/2024" });
});

test("parseInspectionPage reads a priority foundation violation", () => {
	assert.deepEqual(parseInspectionPage(fixture("inspection-foundation.html"), permit), {
		id: "INSP-018986-2026",
		restaurant: "Circle K",
		address: "410 N CENTER ST MESA AZ 85201",
		date: "2026-07-02",
		score: null,
		result: null,
		violations: [{ text: "Adequate Handwashing Sinks, Properly Supplied and Accessible", severity: "Priority Foundation" }],
		notes: "Observed no paper towels at the handwashing station near the cook station at time of inspection. Handwash sinks must be supplied with hot water of at least 100°F, soap and an approved hand drying provision at all times. Facilities must be maintained in a condition that promotes handwashing. PIC provided hand drying provision for handwash sink at time of inspection. Corrective Action: Corrected at time of inspection."
	});
});

test("parseInspectionPage reads grade, priority and core violations", () => {
	const priority = parseInspectionPage(fixture("inspection-priority.html"), permit);
	assert.equal(priority.result, "B");
	assert.deepEqual(priority.violations, [{ text: "Proper Date Marking and Disposition", severity: "Priority" }]);
	assert.equal(priority.notes, "Provided the PIC with date marking handout.");
	const core = parseInspectionPage(fixture("inspection-core.html"), permit);
	assert.deepEqual(core.violations.map(violation => violation.severity), ["Core", "Core"]);
	assert.match(core.notes, /long unrestrained hair.*Discussed with the PIC/);
});

test("parseInspectionPage handles a clean inspection", () => {
	const clean = parseInspectionPage(fixture("inspection-clean.html"), permit);
	assert.equal(clean.result, "A");
	assert.equal(clean.date, "2026-09-09");
	assert.deepEqual(clean.violations, []);
	assert.equal(clean.notes, "No violations noted at time of inspection.");
});

test("parseInspectionPage falls back to the permit page date when the label is missing", () => {
	const html = fixture("inspection-clean.html").replace('<span class="fw-bold">Inspection Date</span>', '<span class="fw-bold">Date</span>');
	assert.equal(parseInspectionPage(html, { ...permit, date: "7/2/2026" }).date, "2026-07-02");
});

test("fetchCity throws instead of writing a record when an inspection page fails", async () => {
	const response = (body, status) => ({ ok: status === 200, status, text: () => body, json: () => JSON.parse(body) });
	const http = {
		request: async url => {
			if (url.endsWith("/Search/Results")) return response(fixture("search.json"), 200);
			if (url.includes("/Permit/PermitResults/")) return response(fixture("permit.html"), 200);
			return response("<html>Server error</html>", 500);
		}
	};
	const written = [];
	await assert.rejects(
		fetchCity("mesa", { since: "2020-01-01", http, write: record => written.push(record), has: () => false, log: () => {} }),
		/returned 500/
	);
	assert.deepEqual(written, []);
});
