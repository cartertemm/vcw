import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fetchCity, parseBaltimoreReport, parseReports, parseSearch } from "../../sources/baltimore.js";

const fixture = name => readFileSync(new URL(`../fixtures/baltimore/${name}`, import.meta.url), "utf8");

test("parseSearch reads facilities and the total", () => {
	const { total, facilities } = parseSearch(JSON.parse(fixture("search-1.json")));
	assert.equal(total, 42133);
	assert.equal(facilities.length, 3);
	assert.deepEqual(facilities[1], { facilityId: "9deb1443-fea3-40d8-a7f0-2bd8f5a32ba2", restaurant: "HARVEST FARE SUPERMARKET", address: "2905 HAMILTON AVE", latest: "2026-11-18", reportCount: 45 });
	assert.equal(parseSearch(JSON.parse(fixture("search-2.json"))).facilities[0].latest, null);
});

test("parseReports lists reports with iso dates", () => {
	assert.deepEqual(parseReports(JSON.parse(fixture("reports.json")))[1], { id: "ec69a37a-6b80-4cb8-a7cd-98289dac51d0", date: "2026-10-08", hasFile: true });
});

test("parseBaltimoreReport splits the report into violations and inspector notes", () => {
	const report = parseBaltimoreReport(fixture("report.txt"));
	assert.equal(report.violations.length, 18);
	assert.deepEqual(report.violations[1], {
		text: "The person-in-charge shall ensure that when storing and holding food, containers of food are stored in a manner that will protect from splash and other contamination",
		severity: null
	});
	assert.equal(report.violations[17].text, "The person-in-charge shall ensure that a wall, ceiling, door, window, skylight, and similar closure is kept clean");
	assert.match(report.notes, /^OBSERVED NO THERMOMETER PROVIDED FOR PREP LINE LOW BOY OR REACH IN FRIDGE AT FRONT\. /);
	assert.match(report.notes, / OBSERVED FLIES IN KITCHEN\. /);
	assert.match(report.notes, /OBSERVED BUILD UP ON WALLS THROUGHOUT FACILITY\.$/);
	assert.doesNotMatch(report.notes, /YES NO|Health Code|\d{2} /);
});

test("parseBaltimoreReport keeps complaint text when nothing was cited", () => {
	const report = parseBaltimoreReport(fixture("report-complaint.txt"));
	assert.deepEqual(report.violations, []);
	assert.match(report.notes, /^SR#26-01060337 - CUSTOMER ALLEGED THAT POULTRY IS INFESTED/);
	assert.match(report.notes, /HANDLING OF THE PRODUCT\.\.$/);
});

test("parseBaltimoreReport removes email addresses", () => {
	const text = "OBSERVATIONS AND CORRECTIVE ACTIONS\n   The person-in-charge shall keep records for staff@baltimorecity.gov [10.15.03.22]. OBSERVED NO PEST CONTROL RECORD. SEND TO INSPECTOR.A@EXAMPLE.GOV WITHIN 7 DAYS. Corrected On Site: []\n";
	assert.deepEqual(parseBaltimoreReport(text), {
		violations: [{ text: "The person-in-charge shall keep records for", severity: null }],
		notes: "OBSERVED NO PEST CONTROL RECORD. SEND TO WITHIN 7 DAYS."
	});
});

test("fetchCity searches each council district, reads each facility once and stops at facilities with no reports", async () => {
	const requests = [];
	const searches = [];
	const response = body => ({ ok: true, status: 200, headers: new Headers(), body: Buffer.from(body), json: () => JSON.parse(body) });
	const http = {
		request: async (url, { body } = {}) => {
			requests.push(url);
			if (url.endsWith("/search")) {
				const search = JSON.parse(body);
				searches.push(`${search.filters.CityCouncilDistrict}:${search.page}`);
				return response(fixture(`search-${search.page}.json`));
			}
			if (url.endsWith("/reports")) return response(fixture("reports.json"));
			return response("<html>error</html>");
		}
	};
	const logs = [];
	const written = [];
	await fetchCity("baltimore", { since: "2026-09-01", http, write: record => written.push(record), has: id => id === "ec69a37a-6b80-4cb8-a7cd-98289dac51d0", log: message => logs.push(message) });
	assert.deepEqual(written, []);
	assert.deepEqual(searches.slice(0, 4), ["01:1", "01:2", "02:1", "02:2"]);
	assert.equal(searches.length, 28);
	assert.equal(searches.at(-1), "14:2");
	assert.deepEqual(requests.filter(url => url.endsWith("/reports")).map(url => url.split("/").at(-2)), ["9deb1443-fea3-40d8-a7f0-2bd8f5a32ba2", "c0240f0b-9732-4fac-9a3a-7d42c83bc89e"]);
	assert.equal(requests.filter(url => url.endsWith("/download")).length, 2);
	assert.equal(logs.filter(message => message === "report d602db9b-4b7b-465c-96b8-368cf4bacec1 is not a PDF").length, 2);
});
