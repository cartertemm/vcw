import { describeAnswer, isCorrectPick, jobLabel } from "../game.js";
import { paragraph, showScreen } from "../screen.js";

export const SURVIVAL_START_SECONDS = 30;
export const SURVIVAL_CORRECT_BONUS = 1;
export const SURVIVAL_WRONG_PENALTY = 3;

export const meta = {
	title: "Survival",
	description: `You have ${SURVIVAL_START_SECONDS} seconds. A right answer scores a point and adds ${SURVIVAL_CORRECT_BONUS} second. A wrong answer costs ${SURVIVAL_WRONG_PENALTY} seconds. Answer as many as you can before time runs out.`
};

export function applyAnswer(state, correct) {
	return {
		secondsLeft: state.secondsLeft + (correct ? SURVIVAL_CORRECT_BONUS : -SURVIVAL_WRONG_PENALTY),
		score: state.score + (correct ? 1 : 0)
	};
}

export function start(container, deck, onExit) {
	let state = { secondsLeft: SURVIVAL_START_SECONDS, score: 0 };
	const clock = paragraph("");
	const intervalId = setInterval(tick, 1000);
	showRound("");

	function updateClock() {
		clock.textContent = `Seconds left: ${state.secondsLeft}`;
	}

	function tick() {
		state = { ...state, secondsLeft: state.secondsLeft - 1 };
		if (state.secondsLeft <= 0) {
			showResults("");
			return;
		}
		updateClock();
	}

	function showRound(lastAnswer) {
		const pair = deck.nextPair();
		updateClock();
		showScreen(container, {
			heading: lastAnswer
				? `${lastAnswer} Score: ${state.score}. Seconds left: ${state.secondsLeft}. Which job pays more?`
				: "Which job pays more?",
			buttons: [
				...pair.map((job, index) => ({ label: jobLabel(job), onClick: () => handlePick(pair, index) })),
				{ label: "Back to menu", onClick: leave }
			]
		});
		container.append(clock);
	}

	function handlePick(pair, index) {
		const correct = isCorrectPick(pair, index);
		state = applyAnswer(state, correct);
		const answer = describeAnswer(pair, correct);
		if (state.secondsLeft <= 0) {
			showResults(`${answer} `);
		} else {
			showRound(answer);
		}
	}

	function showResults(lastAnswer) {
		clearInterval(intervalId);
		showScreen(container, {
			heading: `${lastAnswer}Time's up. Final score: ${state.score}.`,
			buttons: [
				{ label: "Play again", onClick: () => start(container, deck, onExit) },
				{ label: "Back to menu", onClick: onExit }
			]
		});
	}

	function leave() {
		clearInterval(intervalId);
		onExit();
	}
}
