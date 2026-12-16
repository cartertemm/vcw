import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeEntities, htmlText } from "../fetch/html.js";

test("decodeEntities decodes named, decimal and hex entities once", () => {
	assert.equal(decodeEntities("Joe&#39;s &amp; Bob&apos;s &#x2019;&QUOT;&nbsp;&amp;lt; &copy;"), "Joe's & Bob's ’\" &lt; &copy;");
});

test("htmlText strips tags, turns breaks into spaces and trims", () => {
	assert.equal(htmlText(" <b>Taco&nbsp;Palace</b><br />123  Main<br>St "), "Taco Palace 123 Main St");
});
