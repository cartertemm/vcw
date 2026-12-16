import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { decodeLink, parseFacility, parseInspection, parseResults } from "../../sources/tulsa.js";

const fixture = name => readFileSync(new URL(`../fixtures/tulsa/${name}`, import.meta.url), "utf8");

test("parseResults reads the total and facility links", () => {
	const { total, facilityLinks } = parseResults(fixture("results.html"));
	assert.equal(total, 4664);
	assert.equal(facilityLinks.length, 6);
	assert.equal(facilityLinks[0], "facility.cfm?YWN0aW9uPWRvVmlld0FsbCZmYWNpbGl0eUlEPTExNjE4MDI=");
});

test("decodeLink decodes the base64 query", () => {
	assert.deepEqual(decodeLink("facility.cfm?YWN0aW9uPWRvVmlld0FsbCZmYWNpbGl0eUlEPTExNjE4MDI="), { action: "doViewAll", facilityID: "1161802" });
});

test("parseFacility lists inspections with iso dates", () => {
	const inspections = parseFacility(fixture("facility.html"));
	assert.equal(inspections.length, 3);
	assert.deepEqual(inspections[1], {
		link: "facility.cfm?YWN0aW9uPWRvVmlld0luc3BlY3Rpb24maW5zcGVjdGlvbklEPTExNTQyNzY4JmZhY2lsaXR5SUQ9MTU3MDM1Mw==",
		inspectionId: "11542768",
		date: "2026-03-12"
	});
});

test("parseInspection reads violations, comments and result", () => {
	const inspection = parseInspection(fixture("inspection.html"));
	assert.equal(inspection.violations.length, 7);
	assert.deepEqual(inspection, {
		restaurant: "TULSA HONOR MIDDLE SCHOOL",
		address: "209 S LAKEWOOD AVE S TULSA, OK 74112",
		violations: [
			{ text: "Thermometers provided, accurate, conspicuous", severity: "general" },
			{ text: "Contamination prevented during food preparation, storage & display; Washing fruits/vegetables", severity: "general" },
			{ text: "Food & non-food contact surfaces cleanable, design", severity: "general" },
			{ text: "Non-food contact surfaces clean; Cleaning frequency", severity: "general" },
			{ text: "Floors, walls, ceilings (premises): clean, free of litter; Removal of pests", severity: "general" },
			{ text: "Floors, walls, ceilings (physical facilities): design, maintained, good repair; Outer openings protected", severity: "general" },
			{ text: "Ventilation: installed, maintained; Lighting: adequate, shielded", severity: "general" }
		],
		notes: "Internal thermometers not available, not conspicuous in cold hold units Sneeze guards misisng at service line. Under surface area of shelving above mop sink, not smooth nor easily cleanable. Internal surface areas within cabinets of service line equipment dirty// Mop sink dirty.// Ceiling vents dirty with mild dust build up throughout. Floor sink under 2 vat dirty// Coved base mssing at FRP walls and stainless steel wall in kitchen// Wall and floor at mop sink not smooth nor easily cleanable. Lighting inadequate in hood vent and at section of prep table across from burners. Facility licensed for operation. Please address all violations listed above.Payment collected in form of business check paybale to OSDH for $425 #009496 and City of Tulsa for $160 #009495. Sales tax permit collected as well.",
		result: "Compliant"
	});
});

test("parseInspection returns no violations when none are listed", () => {
	const html = fixture("inspection.html").replace(/<li value[\s\S]*?<\/li>/g, "");
	assert.deepEqual(parseInspection(html).violations, []);
});
