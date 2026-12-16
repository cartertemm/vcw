import { cleanText } from "../fetch/record.js";

export const cities = [{ slug: "columbus", name: "Columbus", state: "OH", hasNotes: true }];

const BASE = "https://col-eco-prod.envisionconnect.com/api/pressAgentClient/";
const PRESS_AGENT_OID = "ba852aaa-ce50-4bb1-93fb-b505012bbe47";
const RESULT_LIMIT = 50;
const MAX_PREFIX_LENGTH = 2;
const PREFIX_CHARACTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const ZIPS = ["43085", ...Array.from({ length: 40 }, (_, index) => String(43201 + index))];
const CITY_NAME = /columbus/i;
const SEVERITIES = { C: "critical", N: "non-critical" };

export function splitColumbusQuery(query) {
	if (query.FacilityName.length >= MAX_PREFIX_LENGTH) return [];
	return [...PREFIX_CHARACTERS].map(character => ({ Zip: query.Zip, FacilityName: query.FacilityName + character }));
}

export function parseColumbusInspections(json, facility) {
	return json.map(inspection => ({
		id: inspection.Oid,
		restaurant: facility.FacilityName,
		address: cleanText(facility.Address),
		date: inspection.activity_date,
		score: null,
		result: null,
		violations: inspection.violations.map(violation => ({
			text: violation.violation_description,
			severity: SEVERITIES[violation.violation_degree] ?? null
		})),
		notes: inspection.violations.map(violation => cleanText(violation.v_memo)).filter(Boolean).join(" ")
	}));
}

function get(http, path, params) {
	const query = new URLSearchParams({ PressAgentOid: PRESS_AGENT_OID, ...params });
	return http.request(`${BASE}${path}?${query}`).then(response => response.json());
}

async function searchFacilities(http, query) {
	const response = await http.request(`${BASE}searchFacilities?PressAgentOid=${PRESS_AGENT_OID}`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(query)
	});
	return response.json();
}

async function collectFacilities(http, zip, log) {
	const found = new Map();
	const pending = [{ Zip: zip, FacilityName: "" }];
	while (pending.length) {
		const query = pending.pop();
		const rows = await searchFacilities(http, query);
		for (const row of rows) found.set(row.FacilityId, row);
		if (rows.length < RESULT_LIMIT) continue;
		const parts = splitColumbusQuery(query);
		if (!parts.length) log(`search capped at ${RESULT_LIMIT}: ${JSON.stringify(query)}`);
		pending.push(...parts);
	}
	return found.values();
}

export async function fetchCity(slug, { since, http, write, has, log }) {
	const seen = new Set();
	let count = 0;
	for (const zip of ZIPS) {
		for (const facility of await collectFacilities(http, zip, log)) {
			if (seen.has(facility.FacilityId) || !CITY_NAME.test(facility.CityStateZip)) continue;
			seen.add(facility.FacilityId);
			const programs = await get(http, "programs", { FacilityId: facility.FacilityId });
			for (const program of programs) {
				const inspections = await get(http, "inspections", { ProgramId: program.ProgramId });
				for (const fields of parseColumbusInspections(inspections, facility)) {
					if (fields.date < since || has(fields.id)) continue;
					write(fields);
					count++;
				}
			}
		}
		log(`zip ${zip}: ${seen.size} facilities, ${count} inspections so far`);
	}
	log(`read ${count} inspections`);
}
