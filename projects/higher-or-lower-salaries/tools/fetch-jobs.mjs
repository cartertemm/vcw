import { readFile, writeFile } from "node:fs/promises";

const MIN_WORKERS = 10;
const ROW_LIMIT = 5000;
const TIMEOUT_MS = 60000;

const SOURCES = [
	{
		place: "New York City",
		domain: "data.cityofnewyork.us",
		dataset: "k397-673e",
		title: "title_description",
		pay: "base_salary",
		where: "pay_basis = 'per Annum' and leave_status_as_of_june_30 = 'ACTIVE'",
		yearColumn: "fiscal_year"
	},
	{
		place: "Chicago",
		domain: "data.cityofchicago.org",
		dataset: "xzkq-xp2w",
		title: "job_titles",
		pay: "annual_salary",
		where: "full_or_part_time = 'F' and salary_or_hourly = 'SALARY'"
	},
	{
		place: "Cincinnati",
		domain: "data.cincinnati-oh.gov",
		dataset: "wmj4-ygbf",
		title: "jobtitle",
		pay: "annual_rt",
		where: "fte = 1"
	},
	{
		place: "Oregon",
		domain: "data.oregon.gov",
		dataset: "4cmg-5yp4",
		title: "classification",
		pay: "annual_salary",
		where: "full_part_time = 'FULL TIME'",
		yearColumn: "fiscal_year"
	},
	{
		place: "Vermont",
		domain: "data.vermont.gov",
		dataset: "jgqy-2smf",
		title: "job_title",
		pay: "salary",
		where: "salary_type = 'Annual'"
	}
];

async function getJson(url) {
	const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
	if (!response.ok) throw new Error(`${response.status} from ${url}: ${await response.text()}`);
	return response.json();
}

function query(source, params) {
	const search = new URLSearchParams(params);
	return getJson(`https://${source.domain}/resource/${source.dataset}.json?${search}`);
}

async function fetchSource(source) {
	const details = await getJson(`https://${source.domain}/api/views/${source.dataset}.json`);
	let where = `${source.where} and ${source.pay} > 0`;
	let year = null;
	if (source.yearColumn) {
		const [row] = await query(source, { $select: `max(${source.yearColumn}) as year` });
		year = row.year;
		where += ` and ${source.yearColumn} = '${year}'`;
	}
	const rows = await query(source, {
		$select: `${source.title} as title, count(*) as workers, median(${source.pay}) as pay`,
		$where: where,
		$group: source.title,
		$having: `count(*) >= ${MIN_WORKERS}`,
		$order: "workers DESC",
		$limit: ROW_LIMIT
	});
	return {
		place: source.place,
		url: `https://${source.domain}/d/${source.dataset}`,
		updated: new Date(details.rowsUpdatedAt * 1000).toISOString().slice(0, 10),
		year,
		titles: rows.map(row => ({ title: row.title, workers: Number(row.workers), pay: Math.round(Number(row.pay)) }))
	};
}

function pickJobs(result, names) {
	const byTitle = new Map(result.titles.map(entry => [entry.title, entry]));
	return Object.entries(names).map(([title, name]) => {
		const entry = byTitle.get(title);
		if (!entry) throw new Error(`${result.place} no longer has at least ${MIN_WORKERS} workers titled "${title}"`);
		return { title: name, place: result.place, pay: entry.pay };
	});
}

const results = await Promise.all(SOURCES.map(fetchSource));

if (process.argv.includes("--list")) {
	for (const { place, titles } of results) {
		for (const { title, workers, pay } of titles) console.log([place, title, workers, pay].join("\t"));
	}
} else {
	const names = JSON.parse(await readFile(new URL("job-names.json", import.meta.url), "utf8"));
	const sources = results.map(({ titles, ...source }) => source);
	const jobs = results.flatMap(result => pickJobs(result, names[result.place]));
	await writeFile(
		new URL("../jobs.js", import.meta.url),
		`export const SOURCES = ${JSON.stringify(sources, null, "\t")};\n\nexport const JOBS = [\n${jobs.map(job => `\t${JSON.stringify(job)}`).join(",\n")}\n];\n`
	);
	console.log(`Wrote ${jobs.length} jobs`);
	for (const { place, updated, year } of sources) console.log(`${place}: updated ${updated}${year ? `, fiscal year ${year}` : ""}`);
}
