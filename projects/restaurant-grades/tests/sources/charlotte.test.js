import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { makeRecord } from "../../fetch/record.js";
import { parseGridPage, parseHiddenFields, parseViolationPage } from "../../sources/charlotte.js";

const fixture = name => readFileSync(new URL(`../fixtures/charlotte/${name}`, import.meta.url), "utf8");

test("reads the hidden form fields", () => {
	assert.deepEqual(parseHiddenFields(fixture("grid.html")), {
		viewState: "/wEPDwUKLTQzNDExNDgwMQ8UKwADZGdkFgJmD2QWAgIDD2QWAgIBD2QWBAID",
		generator: "324C8509"
	});
});

test("reads the grid rows and page count", () => {
	const { rows, totalPages } = parseGridPage(fixture("grid.html"));
	assert.equal(totalPages, 3);
	assert.equal(rows.length, 3);
	assert.deepEqual(rows[1], {
		target: "ctl00$PageContent$VW_PUBLIC_ESTINSPTableControlRepeater$ctl01$ViolationDetails",
		id: "2060015803-2026-12-15",
		restaurant: "CARRIER CORPORATION CAFETERIA",
		address: "9701 OLD STATESVILLE RD",
		date: "12/15/2026",
		score: "97",
		result: "A"
	});
	assert.equal(rows[2].score, "98.50");
});

test("reads violations, comments and general comments", () => {
	const { violations, notes } = parseViolationPage(fixture("violation-carrier.html"));
	assert.deepEqual(violations.map(violation => violation.text), [
		"Time as a Public Health Control; procedures & records",
		"Food properly labeled: original container",
		"Personal cleanliness",
		"Utensils, equipment & linens: properly stored, dried & handled",
		"Equipment, food & non-food contact surfaces approved, cleanable, properly designed, constructed & used",
		"Physical facilities installed, maintained & clean"
	]);
	assert.ok(violations.every(violation => violation.severity === null));
	assert.match(notes, /^Establishment has TPHC procedures for salad bar and hot bar\. .* located in "Health Department" binder\. /);
	assert.match(notes, /Observed light bulbs burned out under two hoods and along hot bar area\. -0 points- 6-501\.11 Floors/);
	assert.match(notes, /Observed ceiling tiles missing in food prep area\. -0\.5 points-$/);
});

test("joins a grid row and its violation page into one record", () => {
	const { target, ...fields } = parseGridPage(fixture("grid.html")).rows[1];
	assert.deepEqual(makeRecord({ ...fields, ...parseViolationPage(fixture("violation-carrier.html")) }), {
		id: "2060015803-2026-12-15",
		restaurant: "CARRIER CORPORATION CAFETERIA",
		address: "9701 OLD STATESVILLE RD",
		date: "2026-12-15",
		score: 97,
		result: "A",
		violations: [
			{ text: "Time as a Public Health Control; procedures & records", severity: null },
			{ text: "Food properly labeled: original container", severity: null },
			{ text: "Personal cleanliness", severity: null },
			{ text: "Utensils, equipment & linens: properly stored, dried & handled", severity: null },
			{ text: "Equipment, food & non-food contact surfaces approved, cleanable, properly designed, constructed & used", severity: null },
			{ text: "Physical facilities installed, maintained & clean", severity: null }
		],
		notes: "Establishment has TPHC procedures for salad bar and hot bar. Start and end times are tracked using date marking stickers. Written TPHC procedures are located in \"Health Department\" binder. Establishment only uses pasteurized shell and carton eggs. 3-501.19(B)(3) Follow written procedures for foods held using Time as a Public Health Control (TPHC) for 4 hours. Food shall be marked to indicate the time that is 4 hours past the point in time when the food is removed from temperature control. Pf Observed no start or discard times for items on hot bar or salad bar. Written procedures state that start and discard times are to be tracked using date marking stickers. CDI - Employee lunch service is from 10:30AM - 2PM. All food is discarded once lunch service is complete. PIC used date marking stickers to note discard times for hot bar and salad bar. -1.5 points- 3-302.12 Label all working containers of food (oils, spices, salts, flour, sugar) except food that is easy to identify such as dry pasta. Observed large bins of flours, spices, and ingredients without labeling. Observed unlabeled shaker and storage containers of spices on prep line. -REPEAT- -1 point- 2-303.11 Remove jewelry on hands and arms while preparing food. A plain ring, such as a wedding band, is allowed. Observed employee preparing food while wearing a watch and bracelet. -0 points- 4-903.11(B)(1) Clean equipment and utensils shall be stored in a self-draining position that allows for air drying. Observed pans on drying rack stored flat and with pooled water along edges (wet stacking). -0 points- 4-501.11 Maintain equipment in good repair. Observed light bulbs burned out under two hoods and along hot bar area. -0 points- 6-501.11 Floors, walls, and ceilings including the attachments such as soap and towel dispensers; light fixtures; and heat/ac vents shall be maintained in good repair. Observed soap dispenser detached from wall at rear handwashing sink. Observed ceiling tiles missing in food prep area. -0.5 points-"
	});
});

test("keeps line breaks inside comments as spaces", () => {
	const { violations, notes } = parseViolationPage(fixture("violation-salted-melon.html"));
	assert.equal(violations.length, 6);
	assert.equal(violations[1].text, "Proper cold holding temperatures");
	assert.match(notes, /^4-602\.11 \(E \)Clean the equipment/);
	assert.match(notes, /cherry tomatoes inside the containers\. CDI - Knife moved/);
	assert.match(notes, /employees' clothing/);
});

test("refuses a page that is not a violation page", () => {
	assert.throws(() => parseViolationPage(fixture("grid.html")), /not a violation page/);
});
