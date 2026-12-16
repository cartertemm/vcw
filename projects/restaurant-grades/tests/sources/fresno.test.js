import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fetchCity, parseDocuments, parseFresnoReport, parseSearchResults, parseToken } from "../../sources/fresno.js";

const fixture = name => readFileSync(new URL(`../fixtures/fresno/${name}`, import.meta.url), "utf8");

test("parseToken reads the antiforgery token", () => {
	assert.equal(parseToken(fixture("home.html")), "CfDJ8Lb4nO4XPehHoNXA3m_2Xp11r0DSZItHjwaBB94fw7aRvyqYspzLSbazgbApJGUeOOjow07Xy6rKUaDUS2eZjVCcaYVeAdFMfzg_1FfR6vHsznOJON36o5SkAsE1iIPPy2FRUgW2wmaiUGWOLVY5B4s");
	assert.equal(parseToken("<html></html>"), null);
});

test("parseSearchResults keeps Fresno facilities only", () => {
	const facilities = parseSearchResults(fixture("search.html"));
	assert.equal(facilities.length, 2);
	assert.deepEqual(facilities[1], { id: "FA00003252", name: "7-ELEVEN #13925", address: "4909 N CEDAR, FRESNO, CA 93726" });
});

test("parseDocuments keeps food inspection reports", () => {
	const docs = parseDocuments(fixture("facility.html"));
	assert.deepEqual(docs.map(doc => [doc.id, doc.date]), [["5040291", "2026-12-11"], ["4876776", "2026-04-22"], ["4742596", "2025-08-21"], ["1736761", "2023-12-05"]]);
	assert.equal(docs[0].url, "/return-document?id=sNzSTiMe5D9AEIkTQ3jHEJk18K0ym3Pg60lVP4ChjNm-OSplY9MLhpO-byza6cM_");
});

test("parseFresnoReport reads violations and notes", () => {
	assert.deepEqual(parseFresnoReport(fixture("ajs-armenian.txt")), {
		violations: [{ text: "Equipment approved, installed, clean, in good repair, with adequate capacity", severity: null }],
		notes: "Observed Fire Suppression System not serviced in over 6 months. Service system every 6 months.",
		result: null
	});
});

test("parseFresnoReport handles items across a page break and general comments", () => {
	const report = parseFresnoReport(fixture("seven-eleven.txt"));
	assert.deepEqual(report.violations.map(violation => violation.text), [
		"Food contact surfaces clean and sanitized",
		"Hot and cold water available",
		"Floor, walls, and ceilings properly built, maintained and clean"
	]);
	assert.match(report.notes, /^Observed Lemon Scented Lysol/);
	assert.match(report.notes, /Water must reach 120°F\./);
	assert.doesNotMatch(report.notes, /Page \d of/);
});

test("parseFresnoReport handles a report with no violations", () => {
	assert.deepEqual(parseFresnoReport(fixture("ace-sushi.txt")), { violations: [], notes: "", result: null });
});

test("fetchCity skips a document that is not a PDF and writes nothing", async () => {
	const response = (body, headers = {}) => ({ status: 200, headers: new Headers(headers), body: Buffer.from(body), text: () => body });
	const http = {
		request: async url => {
			if (url.endsWith("/")) return response("", { "set-cookie": "a=b" });
			if (url.includes("/search-results/inspection/facility")) return response(fixture("facility.html"));
			if (url.includes("/search-results/inspection")) return response(fixture("search.html"));
			return response("<html>Session expired</html>", { "content-type": "text/html" });
		}
	};
	const written = [];
	const logs = [];
	await fetchCity("fresno", { since: "2020-01-01", http, write: record => written.push(record), has: () => false, log: message => logs.push(message) });
	assert.deepEqual(written, []);
	assert.ok(logs.some(message => message.includes("not a PDF") && message.includes("text/html") && message.includes("Session expired")));
});
