import cleanPrompts from "./prompts/clean.js";
import nsfwPrompts from "./prompts/nsfw.js";
import { addSentence, clearStory, createGame, currentScreen, drawPrompt, startStory } from "./story.js";
import { loadGame, saveGame } from "./storage.js";
import { canSpeak, isSpeaking, speak, stopSpeaking } from "./speech.js";

const PACKS = { clean: cleanPrompts, nsfw: nsfwPrompts };
const SCREENS = { start: renderStart, prompt: renderPrompt, pass: renderPass, end: renderEnd };
const STATUS_CLEAR_MS = 3000;

const app = document.getElementById("app");
const statusEl = document.getElementById("status");
let game = loadGame() ?? createGame();
let statusTimer;

function update(nextGame) {
	game = nextGame;
	saveGame(game);
	SCREENS[currentScreen(game)]();
}

function announce(text) {
	clearTimeout(statusTimer);
	statusEl.textContent = text;
	statusTimer = setTimeout(() => {
		statusEl.textContent = "";
	}, STATUS_CLEAR_MS);
}

function show(html) {
	statusEl.textContent = "";
	app.innerHTML = html;
	window.scrollTo(0, 0);
	const heading = app.querySelector("h1");
	heading.tabIndex = -1;
	heading.focus();
}

function onClick(action, handler) {
	app.querySelector(`[data-action="${action}"]`).addEventListener("click", handler);
}

function setUpSentenceForm(onSubmit) {
	const form = app.querySelector("form");
	const input = form.querySelector("textarea");
	const error = form.querySelector(".error");
	input.addEventListener("keydown", event => {
		if (event.key === "Enter" && !event.isComposing) {
			event.preventDefault();
			form.requestSubmit();
		}
	});
	form.addEventListener("submit", event => {
		event.preventDefault();
		if (!input.value.trim()) {
			error.textContent = "Write something first.";
			input.focus();
			return;
		}
		onSubmit(input.value);
	});
}

function renderStart() {
	show(`
		<h1>Lost the Plot</h1>
		<p>A pass-the-phone take on Exquisite Corpse.</p>
		<p>Add a sentence, then pass the phone. You only see what the last person wrote. When the group is ready, someone writes the ending and you all find out what happened.</p>
		<form>
			<fieldset>
				<legend>Prompts</legend>
				<label><input type="radio" name="pack" value="clean"> Clean</label>
				<label><input type="radio" name="pack" value="nsfw"> NSFW</label>
			</fieldset>
			<button type="submit">Start</button>
		</form>
	`);
	const form = app.querySelector("form");
	form.elements.pack.value = game.pack;
	form.addEventListener("submit", event => {
		event.preventDefault();
		update(startStory(game, form.elements.pack.value, PACKS));
	});
}

function renderPrompt() {
	show(`
		<h1></h1>
		<form>
			<label for="sentence">Finish the sentence</label>
			<textarea id="sentence" rows="4" autocomplete="off" autocapitalize="none" enterkeyhint="done" aria-describedby="error"></textarea>
			<p id="error" class="error" role="alert"></p>
			<button type="submit">Done</button>
			<button type="button" data-action="skip">Different prompt</button>
			<button type="button" data-action="back">Back</button>
		</form>
	`);
	app.querySelector("h1").textContent = game.prompt;
	setUpSentenceForm(text => update(addSentence(game, text)));
	onClick("skip", () => update(drawPrompt(game, PACKS)));
	onClick("back", () => update(clearStory(game)));
}

function renderPass() {
	show(`
		<h1>Pass the phone</h1>
		<button type="button" data-action="ready">Ready</button>
		<button type="button" data-action="ending">Next one is the ending</button>
		<button type="button" data-action="discard">Start over</button>
	`);
	onClick("ready", () => renderWrite(false));
	onClick("ending", () => renderWrite(true));
	onClick("discard", renderDiscard);
}

function renderDiscard() {
	show(`
		<h1>Throw this story away?</h1>
		<p>Nobody will get to read it.</p>
		<button type="button" data-action="keep">Keep the story</button>
		<button type="button" data-action="discard">Throw it away</button>
	`);
	onClick("keep", renderPass);
	onClick("discard", () => update(clearStory(game)));
}

function renderWrite(isEnding, draft = "") {
	show(`
		<h1>${isEnding ? "You're writing the ending" : "Your turn"}</h1>
		<p>The last person wrote:</p>
		<blockquote id="last-sentence"></blockquote>
		<form>
			<label for="sentence">${isEnding ? "End the story" : "Add the next sentence"}</label>
			<textarea id="sentence" rows="4" autocomplete="off" enterkeyhint="done" aria-describedby="last-sentence error"></textarea>
			<p id="error" class="error" role="alert"></p>
			<button type="submit">Done</button>
			${isEnding ? `<button type="button" data-action="keep-going">Keep going</button>` : ""}
		</form>
	`);
	const input = app.querySelector("textarea");
	app.querySelector("#last-sentence").textContent = game.sentences.at(-1);
	input.value = draft;
	setUpSentenceForm(text => update(addSentence(game, text, isEnding)));
	if (isEnding) {
		onClick("keep-going", () => renderWrite(false, input.value));
	}
}

function renderEnd() {
	const story = game.sentences.join(" ");
	show(`
		<h1>The end</h1>
		<p id="story"></p>
		${canSpeak ? `<button type="button" data-action="read">Read it aloud</button>` : ""}
		<button type="button" data-action="copy">Copy</button>
		<button type="button" data-action="new">New story</button>
	`);
	app.querySelector("#story").textContent = story;
	if (canSpeak) {
		setUpReadButton(app.querySelector('[data-action="read"]'));
	}
	onClick("copy", async () => {
		try {
			await navigator.clipboard.writeText(story);
			announce("Copied");
		} catch {
			announce("Couldn't copy. Select the story and copy it yourself.");
		}
	});
	onClick("new", () => {
		stopSpeaking();
		update(clearStory(game));
	});
}

function setUpReadButton(button) {
	const showIdle = () => {
		button.textContent = "Read it aloud";
	};
	button.addEventListener("click", () => {
		if (isSpeaking()) {
			stopSpeaking();
			showIdle();
			return;
		}
		button.textContent = "Stop reading";
		speak(game.sentences, showIdle);
	});
}

window.addEventListener("pagehide", stopSpeaking);
SCREENS[currentScreen(game)]();
