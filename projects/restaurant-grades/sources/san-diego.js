export const cities = [{ slug: "san-diego", name: "San Diego", state: "CA", hasNotes: false }];

const SEARCH_URL = "https://www.sdfoodinfo.org/restaurants/search.htm";
const PAGE_SIZE = 200;
const FIRST_ZIP = 92101;
const LAST_ZIP = 92199;
const CITY = "SAN DIEGO";

export function parseSanDiego(json) {
	const records = [];
	for (const facility of json.result ?? []) {
		if (facility.city !== CITY) continue;
		for (const inspection of facility.inspections ?? []) {
			records.push({
				id: inspection.inspection_id,
				restaurant: facility.name,
				address: facility.address,
				date: inspection.completed_date,
				score: inspection.grade ? inspection.score : null,
				result: inspection.grade || null,
				violations: (inspection.violations ?? [])
					.map(violation => ({
						text: violation.violation_accela || violation.violation_text || violation.violation,
						severity: violation.major_violation === "Y" ? "major" : null
					})),
				notes: ""
			});
		}
	}
	return records;
}

function searchBody(zip, page) {
	return `name=&page_number=${page}&page_count=${PAGE_SIZE}&zip=${zip}&lat=32.7&lng=-117.1`;
}

export async function fetchCity(slug, { http, write, log }) {
	for (let zip = FIRST_ZIP; zip <= LAST_ZIP; zip++) {
		let total = 0;
		for (let page = 1; page === 1 || (page - 1) * PAGE_SIZE < total; page++) {
			const response = await http.request(SEARCH_URL, {
				method: "POST",
				headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Requested-With": "XMLHttpRequest" },
				body: searchBody(zip, page)
			});
			const json = response.json();
			total = Number(json.total_count) || 0;
			for (const fields of parseSanDiego(json)) write(fields);
		}
		if (total) log(`zip ${zip}: ${total} facilities`);
	}
}
