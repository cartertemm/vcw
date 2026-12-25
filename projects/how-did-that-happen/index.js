const PACKS = { clean: cleanCases, nsfw: nsfwCases };

const HEADING_HEAD_START_MS = 100;

const app = document.getElementById("app");
const footer = document.querySelector("footer");
let game = loadGame() ?? createGame();

function setGame(nextGame) {
	game = nextGame;
	saveGame(game);
}

function createPage(html) {
	const page = document.createElement("div");
	page.innerHTML = html;
	return page;
}

// Screen readers read part of the new page before the heading if the old page goes away
// before they have caught up with the focus change.
function showPage(page, isStart = false) {
	const heading = page.querySelector("h1");
	heading.tabIndex = -1;
	const isFirstPage = !app.hasChildNodes();
	app.prepend(heading);
	heading.focus();
	window.scrollTo(0, 0);
	if (isFirstPage) {
		app.append(...page.childNodes);
		footer.hidden = !isStart;
		return;
	}
	app.classList.add("switching");
	setTimeout(() => {
		while (heading.nextSibling) {
			heading.nextSibling.remove();
		}
		app.append(...page.childNodes);
		footer.hidden = !isStart;
		app.classList.remove("switching");
	}, HEADING_HEAD_START_MS);
}

function ignoreClicksWhileSwitching(event) {
	if (app.classList.contains("switching")) {
		event.preventDefault();
		event.stopPropagation();
	}
}

function onClick(page, action, handler) {
	page.querySelector(`[data-action="${action}"]`).addEventListener("click", handler);
}

function renderStart() {
	const page = createPage(`
		<h1>How Did That Happen?</h1>
		<p>Real emergency room notes with the object missing. Guess what did it.</p>
		<form role="presentation">
			<fieldset>
				<legend>Cases</legend>
				<label><input type="radio" name="pack" value="clean"> Clean</label>
				<label><input type="radio" name="pack" value="nsfw"> NSFW</label>
			</fieldset>
			<fieldset>
				<legend>How to play</legend>
				<label><input type="radio" name="mode" value="quiz"> Pick from four</label>
				<label><input type="radio" name="mode" value="shout"> Shout it out, for groups</label>
			</fieldset>
			<button type="submit">Start</button>
		</form>
	`);
	const form = page.querySelector("form");
	form.elements.pack.value = game.pack;
	form.elements.mode.value = game.mode;
	form.addEventListener("submit", event => {
		event.preventDefault();
		setGame(startGame(game, form.elements.pack.value, form.elements.mode.value));
		renderQuestion();
	});
	showPage(page, true);
}

function fillHeading(page, text) {
	const [before, after] = text.split(BLANK);
	const line = document.createElement("span");
	line.className = "blank";
	line.setAttribute("aria-hidden", "true");
	const spoken = document.createElement("span");
	spoken.className = "visually-hidden";
	spoken.textContent = "blank";
	page.querySelector("h1").append(before, line, spoken, after);
}

function renderQuestion() {
	const { game: nextGame, current } = drawCase(game, PACKS);
	setGame(nextGame);
	const page = createPage(`
		<h1></h1>
		<p>${current.year}</p>
		<div id="choices"></div>
		<button type="button" data-action="quit">Quit</button>
	`);
	fillHeading(page, current.text);
	const labels = game.mode === "quiz" ? makeChoices(current) : ["Reveal"];
	labels.forEach(label => {
		const button = document.createElement("button");
		button.type = "button";
		button.textContent = label;
		button.addEventListener("click", () => renderAnswer(current, label));
		page.querySelector("#choices").append(button);
	});
	onClick(page, "quit", renderStart);
	showPage(page);
}

function renderAnswer(current, pick) {
	const isQuiz = game.mode === "quiz";
	const isRight = pick === current.answer;
	if (isQuiz) {
		setGame(scoreAnswer(game, isRight));
	}
	const page = createPage(`
		<h1></h1>
		<p id="full"></p>
		<h2>The original note</h2>
		<p id="note"></p>
		<h2>More about this case</h2>
		<ul id="details"></ul>
		${isQuiz ? `<p>Score: ${game.right} out of ${game.total}</p>` : ""}
		<button type="button" data-action="next">Next</button>
		<button type="button" data-action="quit">Quit</button>
	`);
	const verdict = isRight ? "Right! " : "Wrong. ";
	page.querySelector("h1").textContent = `${isQuiz ? verdict : ""}It was ${current.answer}.`;
	page.querySelector("#full").textContent = fillBlank(current);
	page.querySelector("#note").textContent = current.note;
	current.details.forEach(detail => {
		const item = document.createElement("li");
		item.textContent = detail;
		page.querySelector("#details").append(item);
	});
	onClick(page, "next", renderQuestion);
	onClick(page, "quit", renderStart);
	showPage(page);
}

app.addEventListener("click", ignoreClicksWhileSwitching, true);
renderStart();
