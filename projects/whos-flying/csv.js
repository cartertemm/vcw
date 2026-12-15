const QUOTE = '"';
const SEPARATOR = ',';

export function parseCsvLine(line) {
	const cells = [];
	let cell = '';
	let quoted = false;
	for (let i = 0; i < line.length; i++) {
		const char = line[i];
		if (quoted && char === QUOTE && line[i + 1] === QUOTE) {
			cell += QUOTE;
			i++;
		} else if (char === QUOTE) {
			quoted = !quoted;
		} else if (char === SEPARATOR && !quoted) {
			cells.push(cell);
			cell = '';
		} else {
			cell += char;
		}
	}
	cells.push(cell);
	return cells;
}

export function readCsv(text) {
	const [header, ...lines] = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
	const names = parseCsvLine(header);
	return lines.map(line => {
		const cells = parseCsvLine(line);
		return Object.fromEntries(names.map((name, i) => [name, cells[i] ?? '']));
	});
}
