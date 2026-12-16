import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export const USER_AGENT = "restaurant-grades hobby project";
export const MIN_GAP_MS = 1000;
const ROBOTS_AGENT = "restaurant-grades";
const RETRIES = 3;
const RETRY_BASE_MS = 2000;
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

function makeResponse(status, headers, body) {
	return {
		status,
		ok: status >= 200 && status < 300,
		headers,
		body,
		text: () => body.toString("utf8"),
		json: () => JSON.parse(body.toString("utf8"))
	};
}

export function createHttp({ cacheDir, fetchImpl = globalThis.fetch, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), now = Date.now }) {
	const robotsByOrigin = new Map();
	const nextSlotByHost = new Map();

	async function waitTurn(host) {
		const slot = Math.max(now(), nextSlotByHost.get(host) ?? 0);
		nextSlotByHost.set(host, slot + MIN_GAP_MS);
		const delay = slot - now();
		if (delay > 0) await sleep(delay);
	}

	async function send(url, { method, headers, body }) {
		for (let attempt = 0; ; attempt++) {
			await waitTurn(url.host);
			let response;
			try {
				response = await fetchImpl(url, { method, body, redirect: "follow", headers: { ...headers, "User-Agent": USER_AGENT } });
			} catch (error) {
				if (attempt >= RETRIES) throw error;
				await sleep(RETRY_BASE_MS * 2 ** attempt);
				continue;
			}
			if (response.status >= 500 && attempt < RETRIES) {
				await sleep(RETRY_BASE_MS * 2 ** attempt);
				continue;
			}
			return response;
		}
	}

	async function loadRobots(origin) {
		const response = await send(new URL("/robots.txt", origin), { method: "GET", headers: {} });
		if (response.status >= 400 && response.status < 500) return [];
		if (!response.ok) throw new BlockedError(`robots.txt returned ${response.status} for ${origin}`);
		return parseRobots(await response.text());
	}

	function rulesFor(url) {
		if (!robotsByOrigin.has(url.origin)) robotsByOrigin.set(url.origin, loadRobots(url.origin));
		return robotsByOrigin.get(url.origin);
	}

	async function request(input, { method = "GET", headers = {}, body, cache = true } = {}) {
		const url = new URL(input);
		const key = createHash("sha1").update(`${method} ${url} ${body ?? ""}`).digest("hex");
		const cachePath = join(cacheDir, url.host, key);
		if (cache) {
			const hit = await readFile(cachePath).catch(() => null);
			if (hit) return makeResponse(200, new Headers(), hit);
		}
		if (!isAllowed(await rulesFor(url), url.pathname + url.search)) throw new BlockedError(`robots.txt disallows ${url}`);
		const response = await send(url, { method, headers, body });
		if (STOP_STATUSES.has(response.status)) throw new BlockedError(`${response.status} from ${url}`);
		const data = Buffer.from(await response.arrayBuffer());
		if (cache && response.ok) {
			await mkdir(dirname(cachePath), { recursive: true });
			await writeFile(cachePath, data);
		}
		return makeResponse(response.status, response.headers, data);
	}

	return { request };
}
