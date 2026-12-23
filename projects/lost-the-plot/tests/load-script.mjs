import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";

// The game uses plain scripts so that index.html opens straight from disk. They share globals instead of exporting.
export function loadScript(path, resultName = "undefined") {
	runInThisContext(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"), { filename: path });
	return runInThisContext(resultName);
}
