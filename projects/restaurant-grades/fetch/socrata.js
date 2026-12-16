const DEFAULT_PAGE_SIZE = 50000;

export async function* socrataRows(http, { host, dataset, where, order, select, pageSize = DEFAULT_PAGE_SIZE }) {
	for (let offset = 0; ; offset += pageSize) {
		const url = new URL(`https://${host}/resource/${dataset}.json`);
		url.searchParams.set("$where", where);
		url.searchParams.set("$order", order);
		if (select) url.searchParams.set("$select", select);
		url.searchParams.set("$limit", String(pageSize));
		url.searchParams.set("$offset", String(offset));
		const rows = (await http.request(url)).json();
		yield* rows;
		if (rows.length < pageSize) return;
	}
}
