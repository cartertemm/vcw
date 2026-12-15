const STATES_URL = 'https://opensky-network.org/api/states/all';
const FLIGHTS_URL = 'https://opensky-network.org/api/flights/all';
const TOKEN_URL = 'https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token';
const TOKEN_MARGIN_MS = 60_000;
const MS_PER_SECOND = 1000;
const UNAUTHORIZED = 401;
const NOT_FOUND = 404;
const FIELD = { id: 0, callsign: 1, lon: 5, lat: 6, baroAlt: 7, onGround: 8, speed: 9, track: 10, geoAlt: 13, squawk: 14 };

let token = null;

export function trimStates(json) {
	return {
		time: json.time,
		planes: (json.states ?? [])
			.filter(state => !state[FIELD.onGround] && state[FIELD.lon] !== null && state[FIELD.lat] !== null)
			.map(state => ({
				id: state[FIELD.id],
				callsign: (state[FIELD.callsign] ?? '').trim(),
				lon: state[FIELD.lon],
				lat: state[FIELD.lat],
				alt: state[FIELD.geoAlt] ?? state[FIELD.baroAlt],
				speed: state[FIELD.speed],
				track: state[FIELD.track],
				squawk: state[FIELD.squawk],
			})),
	};
}

async function authHeaders(env) {
	if (!env.OPENSKY_CLIENT_ID) return {};
	if (!token || Date.now() > token.expiresAt) {
		const response = await fetch(TOKEN_URL, {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({
				grant_type: 'client_credentials',
				client_id: env.OPENSKY_CLIENT_ID,
				client_secret: env.OPENSKY_CLIENT_SECRET,
			}),
		});
		if (!response.ok) throw new Error(`OpenSky token request failed: ${response.status}`);
		const json = await response.json();
		token = { value: json.access_token, expiresAt: Date.now() + json.expires_in * MS_PER_SECOND - TOKEN_MARGIN_MS };
	}
	return { Authorization: `Bearer ${token.value}` };
}

export async function fetchSnapshot(env) {
	const response = await fetch(STATES_URL, { headers: await authHeaders(env) });
	if (response.status === UNAUTHORIZED) token = null;
	if (!response.ok) throw new Error(`OpenSky states request failed: ${response.status}`);
	return trimStates(await response.json());
}

export async function fetchFlights(env, begin, end) {
	const response = await fetch(`${FLIGHTS_URL}?begin=${begin}&end=${end}`, { headers: await authHeaders(env) });
	if (response.status === NOT_FOUND) return [];
	if (response.status === UNAUTHORIZED) token = null;
	if (!response.ok) throw new Error(`OpenSky flights request failed: ${response.status}`);
	return response.json();
}
