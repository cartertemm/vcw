export const canSpeak = "speechSynthesis" in window;

// Safari can drop the end event of an utterance that nothing references.
let queue = [];

export function speak(sentences, onDone) {
	stopSpeaking();
	// One utterance per sentence, because Chrome cuts off long ones.
	const utterances = sentences.map(sentence => new SpeechSynthesisUtterance(sentence));
	queue = utterances;
	const finish = () => {
		if (queue !== utterances) return;
		queue = [];
		onDone();
	};
	utterances.at(-1).onend = finish;
	utterances.forEach(utterance => {
		utterance.onerror = finish;
		speechSynthesis.speak(utterance);
	});
}

export function stopSpeaking() {
	queue = [];
	if (canSpeak) speechSynthesis.cancel();
}

export function isSpeaking() {
	return queue.length > 0;
}
