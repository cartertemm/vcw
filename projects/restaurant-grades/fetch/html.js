import { cleanText } from "./record.js";

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };

export function decodeEntities(text) {
	return text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (match, dec, hex, name) => {
		if (dec) return String.fromCodePoint(Number(dec));
		if (hex) return String.fromCodePoint(parseInt(hex, 16));
		return ENTITIES[name.toLowerCase()] ?? match;
	});
}

export function htmlText(html) {
	return cleanText(decodeEntities(html.replace(/<[^>]*>/g, " ")));
}
