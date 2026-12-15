export function createPlaneCache(fetchSnapshot, refreshMs, now = Date.now, logError = console.error) {
	let body = null;
	let lastAttempt = -Infinity;
	let pending = null;

	async function refresh() {
		try {
			body = JSON.stringify(await fetchSnapshot());
		} catch (error) {
			logError(error);
		}
	}

	return {
		async get() {
			if (now() - lastAttempt >= refreshMs) {
				lastAttempt = now();
				pending = refresh();
			}
			await pending;
			return body;
		},
	};
}
