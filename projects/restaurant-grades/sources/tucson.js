import { cleanText, toIsoDate } from "../fetch/record.js";

export const cities = [{ slug: "tucson", name: "Tucson", state: "AZ", hasNotes: true }];

const BASE = "https://healthinspect.pima.gov/portal/api/v0/portal";
const PROGRAM_ID = "c1df4447-c948-4d39-a649-b8855a33b857";
const CITY_MARKER = "Tucson AZ";
const OUT_OF_COMPLIANCE = "Out of Compliance";
const FACILITY_BODY = {
	sort: [{ field: "FacilityName", order: "asc" }],
	disclosureProgramId: PROGRAM_ID,
	fields: ["FacilityName", "FacilityType", "SiteAddress", "LastInspectionDate"]
};

function joinText(parts) {
	return parts.map(cleanText).filter(Boolean).join(" ");
}

export function parseFacilities(json) {
	return json.result.map(row => ({
		id: row.id,
		name: row.facilityName,
		address: row.siteAddress,
		lastInspectionDate: toIsoDate(row.lastInspectionDate)
	}));
}

export function parseInspections(json) {
	return json.map(row => ({
		id: row.id,
		date: toIsoDate(row.inspectionDate),
		result: cleanText(row.hazardRating) || null,
		notes: joinText([row.openingComments, row.closingComments])
	}));
}

export function parseResults(json) {
	const violations = [];
	const notes = [];
	for (const item of json) {
		const comments = item.cannedComments ?? [];
		if (item.result === OUT_OF_COMPLIANCE) {
			violations.push({ text: item.description, severity: comments[0]?.severity ?? null });
		}
		notes.push(item.writtenComment, item.responseComment);
		for (const comment of comments) notes.push(comment.observationComment, comment.responseComment);
	}
	return { violations, notes: joinText(notes) };
}

export async function fetchCity(slug, { since, http, write, has, log }) {
	const facilityResponse = await http.request(`${BASE}/disclosure/program/facilities`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(FACILITY_BODY)
	});
	const facilities = parseFacilities(facilityResponse.json())
		.filter(facility => facility.address?.includes(CITY_MARKER) && facility.lastInspectionDate >= since);
	log(`${facilities.length} facilities to check`);
	let count = 0;
	for (const facility of facilities) {
		const inspectionResponse = await http.request(`${BASE}/disclosure/program/${PROGRAM_ID}/facility/${facility.id}/inspectionDetails/`);
		for (const inspection of parseInspections(inspectionResponse.json())) {
			if (inspection.date < since || has(inspection.id)) continue;
			const resultResponse = await http.request(`${BASE}/disclosure/program/inspectionResults/${inspection.id}`);
			const { violations, notes } = parseResults(resultResponse.json());
			write({
				id: inspection.id,
				restaurant: facility.name,
				address: facility.address,
				date: inspection.date,
				score: null,
				result: inspection.result,
				violations,
				notes: joinText([inspection.notes, notes])
			});
			count++;
		}
	}
	log(`read ${count} inspections`);
}
