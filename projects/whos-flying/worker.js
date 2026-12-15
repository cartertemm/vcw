import { DurableObject } from 'cloudflare:workers';
import { fetchSnapshot } from './opensky.js';

const REFRESH_MS = 90_000;
const API_PATH = '/api/planes';
const STORE_NAME = 'global';
const UNAVAILABLE_MESSAGE = 'Flight data is not available right now.';
const SERVICE_UNAVAILABLE = 503;

export class PlaneStore extends DurableObject {
	body = null;
	lastAttempt = 0;
	pending = null;

	async fetch() {
		if (Date.now() - this.lastAttempt >= REFRESH_MS) {
			this.lastAttempt = Date.now();
			this.pending = this.refresh();
		}
		await this.pending;
		if (!this.body) return new Response(UNAVAILABLE_MESSAGE, { status: SERVICE_UNAVAILABLE });
		return new Response(this.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
	}

	async refresh() {
		try {
			this.body = JSON.stringify(await fetchSnapshot(this.env));
		} catch (error) {
			console.error(error);
		}
	}
}

export default {
	async fetch(request, env) {
		if (new URL(request.url).pathname !== API_PATH) return env.ASSETS.fetch(request);
		return env.PLANE_STORE.get(env.PLANE_STORE.idFromName(STORE_NAME)).fetch(request);
	},
};
