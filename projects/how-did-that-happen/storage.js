const STORAGE_KEY = "how-did-that-happen";

// Reading localStorage throws in sandboxed iframes, such as the VibeCode Weekly demo runner.
function loadGame() {
	try {
		return JSON.parse(localStorage.getItem(STORAGE_KEY));
	} catch {
		return null;
	}
}

function saveGame(game) {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(game));
	} catch {}
}
