const HOST = "https://envapp.maricopa.gov";
const FOOD_PERMIT_PREFIX = "Food Establishment";

const MESA_ZIPS = range(85201, 85215);
const PHOENIX_ZIPS = [...range(85003, 85087), ...range(85301, 85310)];

export const cities = [
	{ slug: "phoenix", name: "Phoenix", state: "AZ", hasNotes: true },
	{ slug: "mesa", name: "Mesa", state: "AZ", hasNotes: true }
];

const CITY_SETTINGS = {
	phoenix: { zips: PHOENIX_ZIPS, addressMarker: / PHOENIX AZ /i },
	mesa: { zips: MESA_ZIPS, addressMarker: / MESA AZ /i }
};

function range(first, last) {
	return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };

function decode(text) {
	return text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (match, dec, hex, name) => {
		if (dec) return String.fromCodePoint(Number(dec));
		if (hex) return String.fromCodePoint(parseInt(hex, 16));
		return ENTITIES[name.toLowerCase()] ?? match;
	});
}

function plainText(html) {
	return decode(html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

export function parseSearch(json) {
	return json.data
		.filter(permit => permit.permitType.startsWith(FOOD_PERMIT_PREFIX))
		.map(permit => ({
			permitId: permit.permitId,
			permitType: permit.permitType,
			businessName: permit.businessName,
			address: permit.businessAddressConcat
		}));
}

export function parsePermitPage(html) {
	const inspections = [];
	for (const row of html.split(/<tr[\s>]/).slice(1)) {
		const link = row.match(/href="\/Inspection\/[^/"]+\/([^"]+)"/);
		const date = row.match(/<td[^>]*>\s*(\d{1,2}\/\d{1,2}\/\d{4})\s*<\/td>/);
		if (link && date) inspections.push({ inspectionId: link[1], date: date[1] });
	}
	return inspections;
}

function toIso(usDate) {
	const [month, day, year] = usDate.split("/");
	return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

function labelValue(html, label) {
	const match = html.match(new RegExp(`<span class="fw-bold">${label}</span><br />([\\s\\S]*?)</div>`));
	return match ? plainText(match[1]) : "";
}

function parseViolations(html) {
	const section = html.match(/id="Violations">([\s\S]*?)<div class="row">/)?.[1] ?? "";
	return section.split(/<span class="fw-bold">Violation #:<\/span>/).slice(1).map(block => {
		const text = plainText(block.match(/<span class="fw-bold">Description:<\/span>([\s\S]*?)<\/p>/)?.[1] ?? "");
		const comment = plainText(block.match(/<p class='mb-1'>([\s\S]*?)<\/p>/)?.[1] ?? "");
		const severity = comment.match(/ - (Priority Foundation|Priority|Core):/)?.[1] ?? null;
		const note = comment.match(/Addl Notes:\s*(.*)$/)?.[1] ?? "";
		return { text, severity, note };
	});
}

function parseDetails(html) {
	const details = html.match(/<div id="linkify"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? "";
	return plainText(details)
		.replace(/Predefined Comment:/g, "")
		.replace(/No County legal action will result from this inspection\./g, "")
		.replace(/\s+/g, " ")
		.trim();
}

export function parseInspectionPage(html, permit) {
	const grade = labelValue(html, "Grade");
	const violations = parseViolations(html);
	const notes = [...violations.map(violation => violation.note), parseDetails(html)].filter(Boolean).join(" ");
	return {
		id: permit.inspectionId,
		restaurant: labelValue(html, "Business Name") || permit.businessName,
		address: labelValue(html, "Business Address") || permit.address,
		date: toIso(labelValue(html, "Inspection Date")),
		score: null,
		result: /^[A-D]$/.test(grade) ? grade : null,
		violations: violations.map(({ text, severity }) => ({ text, severity })),
		notes
	};
}

async function searchZip(http, zip) {
	const response = await http.request(`${HOST}/Search/Results`, {
		method: "POST",
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body: `licenseSearchParams[Zip]=${zip}`
	});
	return parseSearch(response.json());
}

export async function fetchCity(slug, { since, http, write, has, log }) {
	const { zips, addressMarker } = CITY_SETTINGS[slug];
	const seenPermits = new Set();
	for (const zip of zips) {
		const permits = (await searchZip(http, zip)).filter(permit => addressMarker.test(permit.address) && !seenPermits.has(permit.permitId));
		log(`zip ${zip}: ${permits.length} permits`);
		for (const permit of permits) {
			seenPermits.add(permit.permitId);
			const page = await http.request(`${HOST}/Permit/PermitResults/${permit.permitId}`);
			const wanted = parsePermitPage(page.text()).filter(inspection => toIso(inspection.date) >= since && !has(inspection.inspectionId));
			for (const { inspectionId } of wanted) {
				const inspection = await http.request(`${HOST}/Inspection/${permit.permitId}/${inspectionId}`);
				write(parseInspectionPage(inspection.text(), { ...permit, inspectionId }));
			}
		}
	}
}
