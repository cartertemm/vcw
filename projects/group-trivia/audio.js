(function () {
	"use strict";

	const BEEP_INTERVALS_MS = [900, 600, 350];
	const BEEP_GAIN = 0.12;
	let audioContext;

	function tone(frequency, durationMs, volume, type) {
		audioContext ??= new AudioContext();
		audioContext.resume();
		const oscillator = audioContext.createOscillator();
		const gain = audioContext.createGain();
		const start = audioContext.currentTime;
		const end = start + durationMs / 1000;
		oscillator.type = type;
		oscillator.frequency.value = frequency;
		gain.gain.setValueAtTime(volume, start);
		gain.gain.exponentialRampToValueAtTime(0.001, end);
		oscillator.connect(gain).connect(audioContext.destination);
		oscillator.start(start);
		oscillator.stop(end);
	}

	function beep() {
		tone(880, 80, BEEP_GAIN, "square");
	}

	function buzzer() {
		tone(150, 900, BEEP_GAIN * 2, "sawtooth");
	}

	function createClock(playBeep) {
		let timeoutId;
		return {
			start(totalMs) {
				const startedAt = Date.now();
				const tick = () => {
					const phase = Math.floor((Date.now() - startedAt) / totalMs * BEEP_INTERVALS_MS.length);
					if (phase < BEEP_INTERVALS_MS.length) {
						playBeep();
						timeoutId = setTimeout(tick, BEEP_INTERVALS_MS[phase]);
					}
				};
				tick();
			},
			stop() {
				clearTimeout(timeoutId);
			},
		};
	}

	globalThis.TriviaAudio = { createClock, beep, buzzer };
})();
