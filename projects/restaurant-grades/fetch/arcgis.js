const DEFAULT_PAGE_SIZE = 1000;

export async function* arcgisRows(http, { layerUrl, where, outFields = "*", pageSize = DEFAULT_PAGE_SIZE, extra = {} }) {
	let offset = 0;
	while (true) {
		const url = new URL(`${layerUrl}/query`);
		const params = { where, outFields, returnGeometry: "false", f: "json", resultOffset: offset, resultRecordCount: pageSize, ...extra };
		for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
		const data = (await http.request(url)).json();
		if (data.error) throw new Error(`ArcGIS error from ${layerUrl}: ${data.error.message}`);
		const rows = (data.features ?? []).map(feature => feature.attributes);
		yield* rows;
		if (rows.length === 0 || (!data.exceededTransferLimit && rows.length < pageSize)) return;
		offset += rows.length;
	}
}
