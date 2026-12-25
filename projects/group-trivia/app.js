(function () {
	"use strict";

	const {
		createGame, activeTeams, turnTeams, points, undo, setCredit,
		reveal, answerSolo, answerTurn, skip, advance, standings,
	} = globalThis.Trivia;
	const { createClock, beep, buzzer } = globalThis.TriviaAudio;
	const GAME_KEY = "group-trivia-game";
	const USED_KEY = "group-trivia-used";
	const NSFW = "NSFW";
	const TIMER_WARNING_SECONDS = 5;
	const TIMER_TICK_MS = 250;
	const ANNOUNCE_DELAY_MS = 150;
	const FOCUS_HEAD_START_MS = 100;
	const nameList = new Intl.ListFormat("en");

	const byId = (id) => document.getElementById(id);
	const main = document.querySelector("main");
	const footer = document.querySelector("footer");
	const setup = byId("setup");
	const gameView = byId("game");
	const savedView = byId("saved");
	const context = {
		pool: globalThis.TRIVIA_QUESTIONS,
		used: new Set(JSON.parse(localStorage.getItem(USED_KEY) ?? "[]")),
		random: Math.random,
	};
	let game = JSON.parse(localStorage.getItem(GAME_KEY));
	const clock = createClock(beep);
	let timerId;
	let announceId;

	function el(tag, props = {}, ...children) {
		const node = Object.assign(document.createElement(tag), props);
		node.append(...children);
		return node;
	}

	function button(text, onclick, props = {}) {
		return el("button", { type: "button", textContent: text, onclick, ...props });
	}

	function plural(count, word) {
		return `${count} ${word}${count === 1 ? "" : "s"}`;
	}

	function teamName(team) {
		return `Team ${team + 1}`;
	}

	function joinNames(teams) {
		return nameList.format(teams.map(teamName));
	}

	function announce(message) {
		clearTimeout(announceId);
		byId("status").textContent = "";
		announceId = setTimeout(() => {
			byId("status").textContent = message;
		}, ANNOUNCE_DELAY_MS);
	}

	// Screen readers read part of the new screen before the focused text if the old screen
	// goes away before they have caught up with the focus change.
	function switchTo(view, target, finish = () => {}) {
		view.hidden = false;
		target.focus({ preventScroll: true });
		main.classList.add("switching");
		setTimeout(() => {
			[setup, gameView, savedView].forEach((section) => {
				section.hidden = section !== view;
			});
			footer.hidden = view === gameView;
			finish();
			main.classList.remove("switching");
			window.scrollTo(0, 0);
		}, FOCUS_HEAD_START_MS);
	}

	function showGame(before, target, after) {
		target.tabIndex = -1;
		gameView.prepend(target);
		switchTo(gameView, target, () => {
			while (target.nextSibling) {
				target.nextSibling.remove();
			}
			target.before(...before);
			target.after(...after);
			startTimer();
		});
	}

	function ignoreClicksWhileSwitching(event) {
		if (main.classList.contains("switching")) {
			event.preventDefault();
			event.stopPropagation();
		}
	}

	function save() {
		localStorage.setItem(USED_KEY, JSON.stringify([...context.used]));
		if (game.finished) {
			localStorage.removeItem(GAME_KEY);
		} else {
			localStorage.setItem(GAME_KEY, JSON.stringify(game));
		}
	}

	function update(next) {
		stopTimer();
		announce("");
		game = next;
		save();
		if (game.finished) {
			renderEnd();
		} else {
			renderQuestion();
		}
	}

	function isSolo() {
		return game.settings.mode === "solo";
	}

	function gameMarksAnswers() {
		return isSolo() || (game.settings.steal && game.question.showChoices);
	}

	function stopTimer() {
		clearInterval(timerId);
		clock.stop();
	}

	function startTimer() {
		const { timer } = game.settings;
		if (!timer || game.phase === "revealed" || game.finished) {
			return;
		}
		const deadline = Date.now() + timer * 1000;
		let warned = false;
		const tick = () => {
			const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
			byId("timer").textContent = `Time left: ${left}`;
			if (left === 0) {
				stopTimer();
				buzzer();
				timeUp();
			} else if (left <= TIMER_WARNING_SECONDS && !warned) {
				warned = true;
				announce(`${plural(left, "second")} left.`);
			}
		};
		clock.start(timer * 1000);
		tick();
		timerId = setInterval(tick, TIMER_TICK_MS);
	}

	function timeUp() {
		if (isSolo()) {
			update(answerSolo(game, null));
		} else {
			announce("Time's up!");
		}
	}

	function credit(teams) {
		game = setCredit(game, teams);
		save();
		byId("scores").replaceWith(renderScores());
		byId("undo").disabled = false;
		announce(teams.length ? `${plural(points(game), "point")} for ${joinNames(teams)}.` : "No points.");
	}

	function goNext() {
		update(advance(game, context));
	}

	function renderScores() {
		if (isSolo()) {
			const right = Object.values(game.results).reduce((sum, result) => sum + result.right, 0);
			return el("p", { id: "scores" }, `${right} right so far`);
		}
		const items = game.scores.map((score, team) => el("li", {}, `${teamName(team)}: ${score}`));
		return el("div", { id: "scores" }, el("h3", {}, "Scores"), el("ul", {}, ...items));
	}

	function markChoice(choice) {
		if (game.phase === "revealed" && choice === game.question.answer) {
			return { textContent: `${choice} (right answer)`, className: "right" };
		}
		return game.picked.includes(choice)
			? { textContent: `${choice} (wrong)`, className: "wrong" }
			: { textContent: choice };
	}

	function renderChoices() {
		const { choices, showChoices } = game.question;
		if (!showChoices) {
			return [];
		}
		if (!gameMarksAnswers() || game.phase === "revealed") {
			return [el("ul", {}, ...choices.map((choice) => el("li", markChoice(choice))))];
		}
		const choose = (choice) => update(isSolo() ? answerSolo(game, choice) : answerTurn(game, choice));
		const buttons = choices.map((choice) => button(choice, () => choose(choice), {
			...markChoice(choice),
			disabled: game.picked.includes(choice),
		}));
		if (!isSolo()) {
			buttons.push(button("No answer", () => choose(null)));
		}
		return [el("div", { className: "choices" }, ...buttons)];
	}

	function placeText() {
		return game.tied ? `Tiebreaker: ${joinNames(game.tied)}.` : `Question ${game.number} of ${game.total}.`;
	}

	function newsText() {
		const { phase, picked, credited, question, settings } = game;
		if (phase === "question") {
			return settings.steal ? `${teamName(turnTeams(game).current)}'s turn. ` : "";
		}
		if (phase === "steal") {
			return `Wrong. ${teamName(turnTeams(game).stealing)} can steal. `;
		}
		if (!gameMarksAnswers()) {
			return "";
		}
		if (!isSolo()) {
			return credited.length > 0
				? `Right! ${teamName(credited[0])} gets ${plural(points(game), "point")}. `
				: "Wrong. Nobody gets the points. ";
		}
		if (picked[0] === null) {
			return "Time's up! ";
		}
		return picked[0] === question.answer ? "Right! " : "Wrong. ";
	}

	function renderStealHint() {
		if (!game.settings.steal || gameMarksAnswers() || game.phase === "revealed") {
			return [];
		}
		const { current, stealing } = turnTeams(game);
		return [el("p", {}, `${teamName(current)} answers. ${teamName(stealing)} then gives a different answer to steal.`)];
	}

	function renderCredit() {
		if (gameMarksAnswers()) {
			return [];
		}
		const { steal } = game.settings;
		const { current, stealing } = turnTeams(game);
		const teams = steal ? [current, stealing] : activeTeams(game);
		const inputs = teams.map((team) => el("input", {
			type: steal ? "radio" : "checkbox",
			name: "credit",
			value: team,
			checked: game.credited.includes(team),
		}));
		const labels = inputs.map((input, index) => el("label", {}, input, ` ${teamName(teams[index])}`));
		if (steal) {
			const nobody = el("input", { type: "radio", name: "credit", checked: game.credited.length === 0 });
			labels.push(el("label", {}, nobody, " No one"));
		}
		const onchange = () => credit(teams.filter((_, index) => inputs[index].checked));
		return [el("fieldset", { onchange }, el("legend", {}, "Who got it right?"), ...labels)];
	}

	function renderActions() {
		const actions = [];
		if (game.phase === "revealed") {
			actions.push(button("Next", goNext, { className: "primary" }));
		} else if (!gameMarksAnswers()) {
			actions.push(button("Reveal", () => update(reveal(game)), { className: "primary" }));
		}
		if (!isSolo()) {
			actions.push(
				button("Skip", () => update(skip(game, context))),
				button("Undo", () => update(undo(game)), { id: "undo", disabled: game.history.length === 0 }),
			);
		}
		actions.push(button("Leave game", showStart));
		return el("div", {}, ...actions);
	}

	function renderQuestion() {
		const { question, phase, settings } = game;
		const worth = isSolo() ? "" : `, ${plural(points(game), "point")}`;
		const prefix = question.type === "boolean" ? "True or false: " : "";
		const revealed = phase === "revealed";
		const heading = el("h2", {}, (revealed ? "" : newsText()) + prefix + question.question);
		const intro = [
			el("p", {}, `${placeText()} ${question.category}, ${question.difficulty}${worth}.`),
			...renderStealHint(),
		];
		const timer = settings.timer && !revealed ? [el("p", { id: "timer" })] : [];
		const choices = [...timer, ...renderChoices()];
		const controls = [renderActions(), renderScores()];
		if (revealed) {
			const answer = el("h3", {}, `${newsText()}Answer: ${question.answer}`);
			showGame([...intro, heading, ...choices], answer, [...renderCredit(), ...controls]);
		} else {
			showGame(intro, heading, [...choices, ...controls]);
		}
	}

	function renderSoloEnd() {
		const results = Object.entries(game.results);
		const right = results.reduce((sum, [, result]) => sum + result.right, 0);
		const percent = Math.round(right / game.total * 100);
		const items = results.map(([category, result]) => el("li", {}, `${category}: ${result.right} of ${result.asked}`));
		return [`You got ${right} of ${game.total} right (${percent}%)`, el("ul", {}, ...items)];
	}

	function renderTeamsEnd() {
		const ranked = standings(game);
		const items = ranked.map(({ team, score }) => el("li", {}, `${teamName(team)}: ${plural(score, "point")}`));
		return [`${teamName(ranked[0].team)} wins!`, el("ol", {}, ...items)];
	}

	function renderEnd() {
		const [title, list] = isSolo() ? renderSoloEnd() : renderTeamsEnd();
		const actions = [button("New game", showStart, { className: "primary" })];
		if (!isSolo()) {
			actions.push(button("Undo", () => update(undo(game))));
		}
		showGame([], el("h2", {}, title), [list, ...actions]);
	}

	function showStart() {
		stopTimer();
		announce("");
		if (localStorage.getItem(GAME_KEY)) {
			switchTo(savedView, byId("resume"));
		} else {
			switchTo(setup, setup.querySelector("[name=mode]:checked"));
		}
	}

	function readCategories(form) {
		const mode = form.get("categoryMode");
		if (mode === "pick") {
			return form.getAll("categories");
		}
		return mode === "all" ? categories : categories.filter((category) => category !== NSFW);
	}

	function readSetup() {
		const form = new FormData(setup);
		return {
			mode: form.get("mode"),
			categories: readCategories(form),
			difficulties: form.getAll("difficulties"),
			count: Number(form.get("count")),
			timer: Number(form.get("timer")),
			teams: Number(form.get("teams")),
			showChoices: form.has("showChoices"),
			steal: form.has("steal"),
		};
	}

	const categories = [...new Set(context.pool.map((entry) => entry.category))];
	byId("categories").append(...categories.map((category) => el("label", {},
		el("input", { type: "checkbox", name: "categories", value: category }),
		` ${category}`)));

	function showOptions() {
		byId("team-options").hidden = setup.elements.mode.value !== "teams";
		byId("categories").hidden = setup.elements.categoryMode.value !== "pick";
	}

	main.addEventListener("click", ignoreClicksWhileSwitching, true);
	setup.addEventListener("change", showOptions);
	setup.addEventListener("submit", (event) => {
		event.preventDefault();
		const options = readSetup();
		const empty = ["categories", "difficulties"].find((name) => options[name].length === 0);
		if (empty) {
			byId(empty).querySelector("input").focus();
			announce("Pick at least one category and one difficulty.");
			return;
		}
		update(createGame(options, context));
	});
	byId("resume").addEventListener("click", () => update(game));
	byId("start-over").addEventListener("click", () => {
		localStorage.removeItem(GAME_KEY);
		showStart();
	});
	showOptions();
	showStart();
})();
