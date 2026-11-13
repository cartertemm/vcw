const fs = require("fs");
const path = require("path");
const vm = require("vm");

const DATA_FILES = ["data-us.js", "data-ca.js"];

const context = { window: {} };
vm.createContext(context);
for (const file of DATA_FILES) {
	vm.runInContext(fs.readFileSync(path.join(__dirname, file), "utf8"), context, { filename: file });
}

const charts = context.window.FLOWCHARTS || {};
let failed = DATA_FILES.length !== Object.keys(charts).length;

for (const [code, chart] of Object.entries(charts)) {
	const problems = [];
	const ids = Object.keys(chart.nodes);
	for (const [id, node] of Object.entries(chart.nodes)) {
		if (!chart.phases[node.phase]) problems.push(`${id}: bad phase ${node.phase}`);
		for (const link of node.links) {
			if (!chart.nodes[link.to]) problems.push(`${id}: link to missing ${link.to}`);
		}
	}
	const seen = new Set();
	const queue = [chart.start];
	while (queue.length) {
		const id = queue.pop();
		if (seen.has(id) || !chart.nodes[id]) continue;
		seen.add(id);
		chart.nodes[id].links.forEach(link => queue.push(link.to));
	}
	ids.filter(id => !seen.has(id)).forEach(id => problems.push(`${id}: unreachable`));
	if (problems.length) {
		failed = true;
		console.log(`FAIL ${code}\n  ${problems.join("\n  ")}`);
	} else {
		console.log(`ok ${code} (${ids.length} nodes)`);
	}
}

if (failed) process.exit(1);
