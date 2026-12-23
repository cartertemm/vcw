import { describeAnswer, isCorrectPick, jobLabel } from "../game.js";
import { showScreen } from "../screen.js";

export const meta = {
	title: "Duel",
	description: "Two jobs at a time. Pick the one that pays more. One wrong pick ends the game. How long a streak can you build?"
};

export function start(container, deck, onExit) {
	let streak = 0;
	const backButton = { label: "Back to menu", onClick: onExit };
	showRound();

	function showRound() {
		const pair = deck.nextPair();
		showScreen(container, {
			heading: streak ? `Which job pays more? Streak: ${streak}.` : "Which job pays more?",
			buttons: [
				...pair.map((job, index) => ({ label: jobLabel(job), onClick: () => handlePick(pair, index) })),
				backButton
			]
		});
	}

	function handlePick(pair, index) {
		if (!isCorrectPick(pair, index)) {
			showScreen(container, {
				heading: `${describeAnswer(pair, false)} Game over. Final streak: ${streak}.`,
				buttons: [{ label: "Play again", onClick: () => start(container, deck, onExit) }, backButton]
			});
			return;
		}
		streak += 1;
		showScreen(container, {
			heading: `${describeAnswer(pair, true)} Streak: ${streak}.`,
			buttons: [{ label: "Next", onClick: showRound }, backButton]
		});
	}
}
