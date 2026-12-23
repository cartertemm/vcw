export function shuffle(list, randomFn = Math.random) {
	const result = list.slice();
	for (let i = result.length - 1; i > 0; i--) {
		const j = Math.floor(randomFn() * (i + 1));
		[result[i], result[j]] = [result[j], result[i]];
	}
	return result;
}

export function createGame() {
	return { pack: "clean", decks: {}, prompt: null, sentences: [], finished: false };
}

export function drawPrompt(game, packs) {
	const deck = game.decks[game.pack]?.length ? game.decks[game.pack] : shuffle(packs[game.pack]);
	return {
		...game,
		prompt: deck[0],
		decks: { ...game.decks, [game.pack]: deck.slice(1) },
	};
}

export function startStory(game, pack, packs) {
	return drawPrompt({ ...clearStory(game), pack }, packs);
}

export function clearStory(game) {
	return { ...game, prompt: null, sentences: [], finished: false };
}

export function tidySentence(text) {
	const tidied = text.trim().replace(/\s+/g, " ");
	return /[\p{L}\p{N}]$/u.test(tidied) ? `${tidied}.` : tidied;
}

export function addSentence(game, text, isEnding = false) {
	const sentence = tidySentence(text);
	const isFirst = game.sentences.length === 0;
	return {
		...game,
		sentences: [...game.sentences, isFirst ? `${game.prompt} ${sentence}` : sentence],
		finished: isEnding,
	};
}

export function currentScreen(game) {
	if (game.finished) return "end";
	if (game.sentences.length > 0) return "pass";
	return game.prompt ? "prompt" : "start";
}
