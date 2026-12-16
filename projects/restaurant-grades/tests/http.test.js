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
		if (typeof next === "function") return next();
		const [status, body, headers] = next ?? [404, ""];
		return new Response(body, { status, headers });
	};
	return { calls, fetchImpl };
}

async function setup(routes, options = {}) {
	const server = fakeServer(routes);
	const sleeps = [];
	const http = createHttp({
		cacheDir: await mkdtemp(join(tmpdir(), "rg-cache-")),
		fetchImpl: server.fetchImpl,
		sleep: async ms => { sleeps.push(ms); },
		now: () => 0,
		...options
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

test("a longer gap spaces requests further apart", async () => {
	const { http, sleeps } = await setup({ "/a": [200, "a"], "/b": [200, "b"] }, { minGapMs: 5000 });
	await Promise.all(["/a", "/b"].map(path => http.request(`https://example.test${path}`)));
	assert.deepEqual(sleeps, [5000, 10000]);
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

test("a redirect is followed and its hop waits its turn", async () => {
	const { http, calls, sleeps } = await setup({ "/a": [302, "", { location: "/b" }], "/b": [200, "done"] });
	assert.equal((await http.request("https://example.test/a")).text(), "done");
	assert.deepEqual(calls.map(call => new URL(call.url).pathname), ["/robots.txt", "/a", "/b"]);
	assert.equal(calls[1].options.redirect, "manual");
	assert.deepEqual(sleeps, [1000, 2000]);
});

test("a redirect to a path robots.txt disallows throws BlockedError", async () => {
	const { http, calls } = await setup({ "/robots.txt": [200, "User-agent: *\nDisallow: /private"], "/a": [302, "", { location: "/private/x" }] });
	await assert.rejects(http.request("https://example.test/a"), BlockedError);
	assert.equal(calls.some(call => call.url.endsWith("/private/x")), false);
});

test("a 302 after POST becomes GET with no body and keeps other headers", async () => {
	const { http, calls } = await setup({ "/a": [302, "", { location: "/b" }], "/b": [200, "ok"] });
	await http.request("https://example.test/a", { method: "POST", body: "x=1", headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: "s=1" } });
	const hop = calls[2].options;
	assert.equal(calls[1].options.method, "POST");
	assert.equal(hop.method, "GET");
	assert.equal(hop.body, undefined);
	assert.equal(hop.headers["Content-Type"], undefined);
	assert.equal(hop.headers.Cookie, "s=1");
});

test("a 307 after POST keeps method and body", async () => {
	const { http, calls } = await setup({ "/a": [307, "", { location: "/b" }], "/b": [200, "ok"] });
	await http.request("https://example.test/a", { method: "POST", body: "x=1", headers: { "Content-Type": "text/plain" } });
	assert.equal(calls[2].options.method, "POST");
	assert.equal(calls[2].options.body, "x=1");
	assert.equal(calls[2].options.headers["Content-Type"], "text/plain");
});

test("response url is the final URL", async () => {
	const { http } = await setup({ "/a": [301, "", { location: "/b?q=1" }], "/b": [200, "ok"] });
	assert.equal((await http.request("https://example.test/a")).url, "https://example.test/b?q=1");
	assert.equal((await http.request("https://example.test/a")).url, "https://example.test/a");
});

test("follow false returns the redirect as is and never caches it", async () => {
	const { http, calls } = await setup({ "/a": [302, "moved", { location: "/b", "set-cookie": "s=1; path=/" }], "/b": [200, "ok"] });
	const response = await http.request("https://example.test/a", { follow: false });
	assert.equal(response.status, 302);
	assert.equal(response.headers.get("location"), "/b");
	assert.deepEqual(response.headers.getSetCookie(), ["s=1; path=/"]);
	assert.equal(response.body.length, 0);
	await http.request("https://example.test/a", { follow: false });
	assert.deepEqual(calls.map(call => new URL(call.url).pathname), ["/robots.txt", "/a", "/a"]);
});

test("more than 5 redirects throws", async () => {
	const { http } = await setup({ "/a": [[302, "", { location: "/a" }], [302, "", { location: "/a" }], [302, "", { location: "/a" }], [302, "", { location: "/a" }], [302, "", { location: "/a" }], [302, "", { location: "/a" }], [302, "", { location: "/a" }]] });
	await assert.rejects(http.request("https://example.test/a"), /redirect/i);
});

test("a timeout is retried and requests carry a signal", async () => {
	const { http, calls, sleeps } = await setup({ "/a": [new DOMException("timed out", "TimeoutError"), [200, "ok"]] });
	assert.equal((await http.request("https://example.test/a")).text(), "ok");
	assert.ok(calls[1].options.signal instanceof AbortSignal);
	assert.ok(sleeps.includes(2000));
});

test("a failed body read is retried", async () => {
	const brokenBody = () => ({ status: 200, headers: new Headers(), arrayBuffer: async () => { throw new TypeError("terminated"); } });
	const { http, calls, sleeps } = await setup({ "/a": [brokenBody, [200, "ok"]] });
	assert.equal((await http.request("https://example.test/a")).text(), "ok");
	assert.equal(calls.filter(call => call.url.endsWith("/a")).length, 2);
	assert.ok(sleeps.includes(2000));
});
