import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export const USER_AGENT = "restaurant-grades hobby project";
export const MIN_GAP_MS = 1000;
const ROBOTS_AGENT = "restaurant-grades";
const RETRIES = 3;
const RETRY_BASE_MS = 2000;
const HEADERS_TIMEOUT_MS = 60000;
const BODY_TIMEOUT_MS = 30 * 60000;
const MAX_REDIRECTS = 5;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const METHOD_CHANGING_REDIRECTS = new Set([301, 302, 303]);
const STOP_STATUSES = new Set([403, 418, 429]);

export class BlockedError extends Error {}

export function parseRobots(text, agent = ROBOTS_AGENT) {
	const groups = [];
	let current = null;
	let lastWasAgent = false;
	for (const rawLine of text.split(/\r?\n/)) {
		const match = rawLine.replace(/#.*/, "").trim().match(/^([a-z-]+)\s*:\s*(.*)$/i);
		if (!match) continue;
		const key = match[1].toLowerCase();
		const value = match[2].trim();
		if (key === "user-agent") {
			if (!lastWasAgent) {
				current = { agents: [], rules: [] };
				groups.push(current);
			}
			current.agents.push(value.toLowerCase());
			lastWasAgent = true;
			continue;
		}
		lastWasAgent = false;
		if (current && value && (key === "allow" || key === "disallow")) current.rules.push({ allow: key === "allow", path: value });
	}
	const mine = groups.filter(group => group.agents.some(name => name !== "*" && agent.includes(name)));
	const chosen = mine.length ? mine : groups.filter(group => group.agents.includes("*"));
	return chosen.flatMap(group => group.rules);
}

function ruleMatches(pattern, path) {
	const anchored = pattern.endsWith("$");
	const body = (anchored ? pattern.slice(0, -1) : pattern).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
	return new RegExp(`^${body}${anchored ? "$" : ""}`).test(path);
}

export function isAllowed(rules, path) {
	let best = null;
	for (const rule of rules) {
		if (!ruleMatches(rule.path, path)) continue;
		if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow)) best = rule;
	}
	return !best || best.allow;
}

function makeResponse(status, headers, body, url) {
	return {
		status,
		url,
		ok: status >= 200 && status < 300,
		headers,
		body,
		text: () => body.toString("utf8"),
		json: () => JSON.parse(body.toString("utf8"))
	};
}

export function createHttp({ cacheDir, minGapMs = MIN_GAP_MS, fetchImpl = globalThis.fetch, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), now = Date.now }) {
	const robotsByOrigin = new Map();
	const nextSlotByHost = new Map();

	async function waitTurn(host) {
		const slot = Math.max(now(), nextSlotByHost.get(host) ?? 0);
		nextSlotByHost.set(host, slot + minGapMs);
		const delay = slot - now();
		if (delay > 0) await sleep(delay);
	}

	async function send(url, { method, headers, body }) {
		for (let attempt = 0; ; attempt++) {
			await waitTurn(url.host);
			const headersDeadline = new AbortController();
			const headersTimer = setTimeout(() => headersDeadline.abort(new DOMException("no response headers in time", "TimeoutError")), HEADERS_TIMEOUT_MS);
			const signal = AbortSignal.any([headersDeadline.signal, AbortSignal.timeout(BODY_TIMEOUT_MS)]);
			let response;
			let data;
			try {
				response = await fetchImpl(url, { method, body, redirect: "manual", signal, headers: { ...headers, "User-Agent": USER_AGENT } }).finally(() => clearTimeout(headersTimer));
				data = Buffer.from(await response.arrayBuffer());
			} catch (error) {
				if (attempt >= RETRIES) throw error;
				await sleep(RETRY_BASE_MS * 2 ** attempt);
				continue;
			}
			if (response.status >= 500 && attempt < RETRIES) {
				await sleep(RETRY_BASE_MS * 2 ** attempt);
				continue;
			}
			return makeResponse(response.status, response.headers, data, url.href);
		}
	}

	async function sendFollowing(startUrl, startOptions, checkUrl) {
		let url = startUrl;
		let options = startOptions;
		for (let hop = 0; ; hop++) {
			if (hop > 0) await checkUrl(url);
			const response = await send(url, options);
			const location = response.headers.get("location");
			if (!REDIRECT_STATUSES.has(response.status) || !location) return { response, url };
			if (hop >= MAX_REDIRECTS) throw new Error(`more than ${MAX_REDIRECTS} redirects from ${startUrl}`);
			url = new URL(location, url);
			if (METHOD_CHANGING_REDIRECTS.has(response.status) && options.method !== "GET" && options.method !== "HEAD") {
				const headers = Object.fromEntries(Object.entries(options.headers).filter(([name]) => name.toLowerCase() !== "content-type"));
				options = { method: "GET", headers };
			}
		}
	}

	async function loadRobots(origin) {
		const { response } = await sendFollowing(new URL("/robots.txt", origin), { method: "GET", headers: {} }, async () => {});
		if (response.status >= 400 && response.status < 500) return [];
		if (!response.ok) throw new BlockedError(`robots.txt returned ${response.status} for ${origin}`);
		return parseRobots(response.text());
	}

	function rulesFor(url) {
		if (!robotsByOrigin.has(url.origin)) robotsByOrigin.set(url.origin, loadRobots(url.origin));
		return robotsByOrigin.get(url.origin);
	}

	async function assertAllowed(url) {
		if (!isAllowed(await rulesFor(url), url.pathname + url.search)) throw new BlockedError(`robots.txt disallows ${url}`);
	}

	async function request(input, { method = "GET", headers = {}, body, cache = true, follow = true } = {}) {
		const url = new URL(input);
		const key = createHash("sha1").update(`${method} ${url} ${body ?? ""}`).digest("hex");
		const cachePath = join(cacheDir, url.host, key);
		if (cache) {
			const hit = await readFile(cachePath).catch(() => null);
			if (hit) return makeResponse(200, new Headers(), hit, url.href);
		}
		await assertAllowed(url);
		const { response, url: finalUrl } = follow ? await sendFollowing(url, { method, headers, body }, assertAllowed) : { response: await send(url, { method, headers, body }), url };
		if (STOP_STATUSES.has(response.status)) throw new BlockedError(`${response.status} from ${finalUrl}`);
		if (!follow && REDIRECT_STATUSES.has(response.status)) return makeResponse(response.status, response.headers, Buffer.alloc(0), finalUrl.href);
		if (cache && response.ok) {
			await mkdir(dirname(cachePath), { recursive: true });
			await writeFile(cachePath, response.body);
		}
		return response;
	}

	return { request };
}
