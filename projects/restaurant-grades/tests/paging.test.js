import { test } from "node:test";
import assert from "node:assert/strict";
import { socrataRows } from "../fetch/socrata.js";
import { arcgisRows } from "../fetch/arcgis.js";

function fakeHttp(pages) {
	const urls = [];
	return {
		urls,
		request: async url => {
			urls.push(new URL(url));
			const page = pages.shift() ?? [];
			return { json: () => page };
		}
	};
}

test("socrataRows pages until a short page", async () => {
	const http = fakeHttp([[{ a: 1 }, { a: 2 }], [{ a: 3 }]]);
	const rows = [];
	for await (const row of socrataRows(http, { host: "data.example.test", dataset: "abcd-1234", where: "x > 1", order: "id", pageSize: 2 })) rows.push(row);
	assert.deepEqual(rows, [{ a: 1 }, { a: 2 }, { a: 3 }]);
	assert.equal(http.urls[1].searchParams.get("$offset"), "2");
	assert.equal(http.urls[0].pathname, "/resource/abcd-1234.json");
	assert.equal(http.urls[0].searchParams.get("$where"), "x > 1");
});

test("arcgisRows pages by rows received and stops on an empty page", async () => {
	const http = fakeHttp([
		{ features: [{ attributes: { a: 1 } }, { attributes: { a: 2 } }], exceededTransferLimit: true },
		{ features: [{ attributes: { a: 3 } }] }
	]);
	const rows = [];
	for await (const row of arcgisRows(http, { layerUrl: "https://gis.example.test/FeatureServer/0", where: "1=1", pageSize: 1000 })) rows.push(row);
	assert.deepEqual(rows, [{ a: 1 }, { a: 2 }, { a: 3 }]);
	assert.equal(http.urls[1].searchParams.get("resultOffset"), "2");
	assert.equal(http.urls[0].pathname, "/FeatureServer/0/query");
});

test("arcgisRows throws on an error payload", async () => {
	const http = fakeHttp([{ error: { code: 400, message: "bad where" } }]);
	await assert.rejects(async () => { for await (const row of arcgisRows(http, { layerUrl: "https://gis.example.test/x", where: "?" })) row; }, /bad where/);
});
