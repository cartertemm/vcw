import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseRobots, isAllowed, createHttp, BlockedError, USER_AGENT } from "../fetch/http.js";

function fakeServer(routes) {
	const calls = [];
	const fetchImpl = async (url, options) => {
		calls.push({ url: String(url), options });
		const route = routes[new URL(url).pathname];
		const isQueue = Array.isArray(route) && typeof route[0] !== "number";
		const next = isQueue ? route.shift() : route;
		if (next instanceof Error) throw next;
		const [status, body] = next ?? [404, ""];
		return new Response(body, { status });
	};
	return { calls, fetchImpl };
}

async function setup(routes) {
	const server = fakeServer(routes);
	const sleeps = [];
	const http = createHttp({
		cacheDir: await mkdtemp(join(tmpdir(), "rg-cache-")),
		fetchImpl: server.fetchImpl,
		sleep: async ms => { sleeps.push(ms); },
		now: () => 0
	});
	return { http, calls: server.calls, sleeps };
}

test("parseRobots uses the * group and longest match wins", () => {
	const rules = parseRobots("User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /private\nAllow: /private/ok\n");
	assert.equal(isAllowed(rules, "/public"), true);
	assert.equal(isAllowed(rules, "/private/x"), false);
	assert.equal(isAllowed(rules, "/private/ok/1"), true);
});

test("parseRobots handles wildcards and empty disallow", () => {
	assert.equal(isAllowed(parseRobots("User-agent: *\nDisallow: /*.pdf$"), "/a/b.pdf"), false);
	assert.equal(isAllowed(parseRobots("User-agent: *\nDisallow: /*.pdf$"), "/a/b.pdfx"), true);
	assert.equal(isAllowed(parseRobots("User-agent: *\nDisallow:"), "/anything"), true);
});

test("request refuses paths robots.txt disallows", async () => {
	const { http, calls } = await setup({ "/robots.txt": [200, "User-agent: *\nDisallow: /api/"] });
	await assert.rejects(http.request("https://example.test/api/x"), BlockedError);
	assert.deepEqual(calls.map(call => new URL(call.url).pathname), ["/robots.txt"]);
});

test("request sends our User-Agent and returns the body", async () => {
	const { http, calls } = await setup({ "/data": [200, '{"a":1}'] });
	const response = await http.request("https://example.test/data", { headers: { "User-Agent": "Mozilla" } });
	assert.deepEqual(response.json(), { a: 1 });
	assert.equal(calls[1].options.headers["User-Agent"], USER_AGENT);
});

test("requests to one host are spaced 1 second apart", async () => {
	const { http, sleeps } = await setup({ "/a": [200, "a"], "/b": [200, "b"], "/c": [200, "c"] });
	await Promise.all(["/a", "/b", "/c"].map(path => http.request(`https://example.test${path}`)));
	assert.deepEqual(sleeps, [1000, 2000, 3000]);
});

test("a repeated request comes from the cache", async () => {
	const { http, calls } = await setup({ "/a": [[200, "first"], [200, "second"]] });
	await http.request("https://example.test/a");
	const again = await http.request("https://example.test/a");
	assert.equal(again.text(), "first");
	assert.equal(calls.length, 2);
});

test("cache false always asks the server", async () => {
	const { http } = await setup({ "/a": [[200, "first"], [200, "second"]] });
	await http.request("https://example.test/a", { cache: false });
	assert.equal((await http.request("https://example.test/a", { cache: false })).text(), "second");
});

test("403, 418 and 429 stop with BlockedError", async () => {
	for (const status of [403, 418, 429]) {
		const { http } = await setup({ "/a": [status, ""] });
		await assert.rejects(http.request("https://example.test/a"), BlockedError);
	}
});

test("5xx and network errors are retried", async () => {
	const { http } = await setup({ "/a": [[500, ""], new TypeError("reset"), [200, "ok"]] });
	assert.equal((await http.request("https://example.test/a")).text(), "ok");
});

test("a 4xx robots.txt means no rules", async () => {
	const { http } = await setup({ "/robots.txt": [404, ""], "/a": [200, "ok"] });
	assert.equal((await http.request("https://example.test/a")).text(), "ok");
});
