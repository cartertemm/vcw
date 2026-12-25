import { makeDeck } from "./game.js";
import { JOBS, SOURCES } from "./jobs.js";
import * as classic from "./modes/classic.js";
import * as duel from "./modes/duel.js";
import * as survival from "./modes/survival.js";
import { paragraph, showScreen } from "./screen.js";

const MODES = [classic, duel, survival];
const app = document.getElementById("app");
const moreLink = document.getElementById("more");
const deck = makeDeck(JOBS);

function showMenu() {
	moreLink.hidden = false;
	showScreen(app, {
		heading: "Choose a mode",
		buttons: MODES.map(mode => ({ label: mode.meta.title, onClick: () => showInstructions(mode) }))
	});
}

function showInstructions(mode) {
	moreLink.hidden = true;
	showScreen(app, {
		heading: mode.meta.title,
		body: [paragraph(mode.meta.description)],
		buttons: [
			{ label: "Start", onClick: () => mode.start(app, deck, showMenu) },
			{ label: "Back to menu", onClick: showMenu }
		]
	});
}

function listSources() {
	document.getElementById("sources").replaceChildren(...SOURCES.map(source => {
		const item = document.createElement("li");
		const link = document.createElement("a");
		link.href = source.url;
		link.textContent = source.place;
		item.append(link, source.year ? `, fiscal year ${source.year}` : `, updated ${source.updated}`);
		return item;
	}));
}

listSources();
showMenu();
