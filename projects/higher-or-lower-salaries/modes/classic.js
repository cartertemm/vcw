import { describeAnswer, isCorrectPick, jobLabel } from "../game.js";
import { showScreen } from "../screen.js";

export const meta = {
	title: "Classic",
	description: "Two jobs at a time. Pick the one that pays more. There's no time limit, and a wrong answer doesn't end the game."
};

export function updateTally(tally, correct) {
	return {
		correct: tally.correct + (correct ? 1 : 0),
		total: tally.total + 1
	};
}

export function start(container, deck, onExit) {
	let tally = { correct: 0, total: 0 };
	const backButton = { label: "Back to menu", onClick: onExit };
	const scoreText = () => `Score: ${tally.correct} of ${tally.total}.`;
	showRound();

	function showRound() {
		const pair = deck.nextPair();
		showScreen(container, {
			heading: tally.total ? `Which job pays more? ${scoreText()}` : "Which job pays more?",
			buttons: [
				...pair.map((job, index) => ({ label: jobLabel(job), onClick: () => handlePick(pair, index) })),
				backButton
			]
		});
	}

	function handlePick(pair, index) {
		const correct = isCorrectPick(pair, index);
		tally = updateTally(tally, correct);
		showScreen(container, {
			heading: `${describeAnswer(pair, correct)} ${scoreText()}`,
			buttons: [{ label: "Next", onClick: showRound }, backButton]
		});
	}
}
