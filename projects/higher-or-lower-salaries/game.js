export const MIN_PAY_RATIO = 1.1;

function shuffle(list) {
	const result = list.slice();
	for (let i = result.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[result[i], result[j]] = [result[j], result[i]];
	}
	return result;
}

function isFarApart(a, b) {
	return Math.max(a.pay, b.pay) >= Math.min(a.pay, b.pay) * MIN_PAY_RATIO;
}

export function makeDeck(jobs) {
	let pool = [];

	function nextPair() {
		const [first] = pool;
		const second = pool.find(job => isFarApart(first, job));
		if (!second) {
			pool = shuffle(jobs);
			return nextPair();
		}
		pool = pool.filter(job => job !== first && job !== second);
		return shuffle([first, second]);
	}

	return { nextPair };
}

export function isCorrectPick(pair, pickedIndex) {
	return pair[pickedIndex].pay > pair[1 - pickedIndex].pay;
}

export function jobLabel(job) {
	return `${job.title}, ${job.place}`;
}

export function describePay(pair) {
	return pair.map(job => `${jobLabel(job)}: $${job.pay.toLocaleString("en-US")}.`).join(" ");
}

export function describeAnswer(pair, correct) {
	return `${correct ? "Correct." : "Wrong."} ${describePay(pair)}`;
}
