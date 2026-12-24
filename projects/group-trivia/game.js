(function () {
	"use strict";

	const POINTS = { basic: 1, intermediate: 2, advanced: 3 };
	const UNDO_LIMIT = 10;

	function shuffle(list, random) {
		const result = list.slice();
		for (let i = result.length - 1; i > 0; i--) {
			const j = Math.floor(random() * (i + 1));
			[result[i], result[j]] = [result[j], result[i]];
		}
		return result;
	}

	function pickOne(list, random) {
		return list[Math.floor(random() * list.length)];
	}

	function drawQuestion(settings, { pool, used, random }) {
		const eligible = pool.filter((entry) =>
			settings.categories.includes(entry.category) &&
			settings.difficulties.includes(entry.difficulty) &&
			!(settings.steal && entry.type === "boolean"));
		let fresh = eligible.filter((entry) => !used.has(entry.id));
		if (fresh.length === 0) {
			eligible.forEach((entry) => used.delete(entry.id));
			fresh = eligible;
		}
		const category = pickOne([...new Set(fresh.map((entry) => entry.category))], random);
		const entry = pickOne(fresh.filter((candidate) => candidate.category === category), random);
		used.add(entry.id);
		return {
			...entry,
			choices: entry.type === "boolean" ? ["True", "False"] : shuffle([entry.answer, ...entry.wrong], random),
			showChoices: settings.showChoices || entry.needsChoices,
		};
	}

	function deal(state, context) {
		return {
			...state,
			question: drawQuestion(state.settings, context),
			phase: "question",
			picked: [],
			credited: [],
		};
	}

	function createGame(options, context) {
		const settings = options.mode === "solo"
			? { ...options, teams: 0, showChoices: true, steal: false }
			: options;
		const total = settings.steal
			? Math.ceil(settings.count / settings.teams) * settings.teams
			: settings.count;
		return deal({
			settings,
			total,
			number: 1,
			turn: 0,
			tied: null,
			scores: Array(settings.teams).fill(0),
			results: {},
			history: [],
			finished: false,
		}, context);
	}

	function activeTeams(state) {
		return state.tied ?? state.scores.map((_, team) => team);
	}

	function turnTeams(state) {
		const teams = activeTeams(state);
		return {
			current: teams[state.turn % teams.length],
			stealing: teams[(state.turn + 1) % teams.length],
		};
	}

	function points(state) {
		return POINTS[state.question.difficulty];
	}

	function remember(state) {
		return { ...state, history: [...state.history, { ...state, history: [] }].slice(-UNDO_LIMIT) };
	}

	function undo(state) {
		return { ...state.history.at(-1), history: state.history.slice(0, -1) };
	}

	function withCredit(state, teams) {
		const scores = state.scores.map((score, team) =>
			score + points(state) * (teams.includes(team) - state.credited.includes(team)));
		return { ...state, scores, credited: teams };
	}

	function setCredit(state, teams) {
		return withCredit(remember(state), teams);
	}

	function reveal(state) {
		return { ...state, phase: "revealed" };
	}

	function answerSolo(state, choice) {
		const { category, answer } = state.question;
		const { right, asked } = state.results[category] ?? { right: 0, asked: 0 };
		const result = { right: right + (choice === answer), asked: asked + 1 };
		return { ...reveal(state), picked: [choice], results: { ...state.results, [category]: result } };
	}

	function answerTurn(state, choice) {
		const { current, stealing } = turnTeams(state);
		const next = { ...remember(state), picked: [...state.picked, choice] };
		if (choice === state.question.answer) {
			return reveal(withCredit(next, [state.phase === "question" ? current : stealing]));
		}
		return state.phase === "question" ? { ...next, phase: "steal" } : reveal(next);
	}

	function skip(state, context) {
		return deal(withCredit(remember(state), []), context);
	}

	function advance(state, context) {
		const previous = remember(state);
		const next = { ...previous, number: state.number + 1, turn: state.turn + 1 };
		const roundLength = state.settings.steal ? activeTeams(state).length : 1;
		const roundOver = state.tied ? next.turn % roundLength === 0 : state.number === state.total;
		if (!roundOver) {
			return deal(next, context);
		}
		const best = Math.max(...state.scores);
		const leaders = activeTeams(state).filter((team) => state.scores[team] === best);
		if (leaders.length > 1) {
			return deal({ ...next, tied: leaders, turn: 0 }, context);
		}
		return { ...previous, finished: true };
	}

	function standings(state) {
		return state.scores
			.map((score, team) => ({ team, score }))
			.sort((a, b) => b.score - a.score);
	}

	globalThis.Trivia = {
		createGame, activeTeams, turnTeams, points, undo, setCredit,
		reveal, answerSolo, answerTurn, skip, advance, standings,
	};
})();
