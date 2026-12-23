const BLANK = "___";

function shuffle(list, randomFn = Math.random) {
	const result = list.slice();
	for (let i = result.length - 1; i > 0; i--) {
		const j = Math.floor(randomFn() * (i + 1));
		[result[i], result[j]] = [result[j], result[i]];
	}
	return result;
}

function createGame() {
	return { pack: "clean", mode: "quiz", decks: {}, right: 0, total: 0 };
}

function startGame(game, pack, mode) {
	return { ...game, pack, mode, right: 0, total: 0 };
}

function drawCase(game, packs) {
	const cases = packs[game.pack];
	const known = new Set(cases.map(item => item.id));
	const saved = (game.decks[game.pack] ?? []).filter(id => known.has(id));
	const deck = saved.length ? saved : shuffle([...known]);
	return {
		game: { ...game, decks: { ...game.decks, [game.pack]: deck.slice(1) } },
		current: cases.find(item => item.id === deck[0]),
	};
}

function makeChoices(current) {
	return shuffle([current.answer, ...current.wrong]);
}

function scoreAnswer(game, isRight) {
	return { ...game, right: game.right + (isRight ? 1 : 0), total: game.total + 1 };
}

function fillBlank(current) {
	const sentence = current.text.replace(BLANK, () => current.answer);
	return sentence[0].toUpperCase() + sentence.slice(1);
}
