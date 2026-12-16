export function parseCsv(text, delimiter = ",") {
	const rows = [];
	let row = [];
	let field = "";
	let quoted = false;
	for (let index = 0; index < text.length; index++) {
		const char = text[index];
		if (quoted) {
			if (char === '"' && text[index + 1] === '"') {
				field += '"';
				index++;
			} else if (char === '"') {
				quoted = false;
			} else {
				field += char;
			}
		} else if (char === '"') {
			quoted = true;
		} else if (char === delimiter) {
			row.push(field);
			field = "";
		} else if (char === "\n" || char === "\r") {
			if (char === "\r" && text[index + 1] === "\n") index++;
			row.push(field);
			rows.push(row);
			row = [];
			field = "";
		} else {
			field += char;
		}
	}
	if (field || row.length) {
		row.push(field);
		rows.push(row);
	}
	return rows;
}

export function csvObjects(text, delimiter = ",") {
	const [header, ...rows] = parseCsv(text.replace(/^\uFEFF/, ""), delimiter);
	const keys = header.map(key => key.trim());
	return rows.filter(row => row.some(Boolean)).map(row => Object.fromEntries(keys.map((key, index) => [key, row[index] ?? ""])));
}
