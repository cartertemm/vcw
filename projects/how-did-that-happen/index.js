const PACKS = { clean: cleanCases, nsfw: nsfwCases };

const app = document.getElementById("app");
let game = loadGame() ?? createGame();

function setGame(nextGame) {
	game = nextGame;
	saveGame(game);
}

function show(html) {
	app.innerHTML = html;
	window.scrollTo(0, 0);
}

function focusHeading() {
	const heading = app.querySelector("h1");
	heading.tabIndex = -1;
	heading.focus();
}

function onClick(action, handler) {
	app.querySelector(`[data-action="${action}"]`).addEventListener("click", handler);
}

function renderStart() {
	show(`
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
	const form = app.querySelector("form");
	form.elements.pack.value = game.pack;
	form.elements.mode.value = game.mode;
	form.addEventListener("submit", event => {
		event.preventDefault();
		setGame(startGame(game, form.elements.pack.value, form.elements.mode.value));
		renderQuestion();
	});
	focusHeading();
}

function fillHeading(text) {
	const [before, after] = text.split(BLANK);
	const line = document.createElement("span");
	line.className = "blank";
	line.setAttribute("aria-hidden", "true");
	const spoken = document.createElement("span");
	spoken.className = "visually-hidden";
	spoken.textContent = "blank";
	app.querySelector("h1").append(before, line, spoken, after);
}

function renderQuestion() {
	const { game: nextGame, current } = drawCase(game, PACKS);
	setGame(nextGame);
	show(`
		<h1></h1>
		<p>${current.year}</p>
		<div id="choices"></div>
		<button type="button" data-action="quit">Quit</button>
	`);
	fillHeading(current.text);
	const labels = game.mode === "quiz" ? makeChoices(current) : ["Reveal"];
	labels.forEach(label => {
		const button = document.createElement("button");
		button.type = "button";
		button.textContent = label;
		button.addEventListener("click", () => renderAnswer(current, label));
		app.querySelector("#choices").append(button);
	});
	onClick("quit", renderStart);
	focusHeading();
}

function renderAnswer(current, pick) {
	const isQuiz = game.mode === "quiz";
	const isRight = pick === current.answer;
	if (isQuiz) {
		setGame(scoreAnswer(game, isRight));
	}
	show(`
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
	app.querySelector("h1").textContent = `${isQuiz ? verdict : ""}It was ${current.answer}.`;
	app.querySelector("#full").textContent = fillBlank(current);
	app.querySelector("#note").textContent = current.note;
	current.details.forEach(detail => {
		const item = document.createElement("li");
		item.textContent = detail;
		app.querySelector("#details").append(item);
	});
	onClick("next", renderQuestion);
	onClick("quit", renderStart);
	focusHeading();
}

renderStart();
