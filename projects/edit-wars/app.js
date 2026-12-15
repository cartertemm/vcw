(function () {
	const { createTracker, toEdit, cleanSummary, WINDOW_MS } = globalThis.Wars;

	const STREAM_URL = "https://stream.wikimedia.org/v2/stream/mediawiki.page_change.v1";
	const BACKFILL_MS = 15 * 60 * 1000;
	const CAUGHT_UP_LAG_MS = 30 * 1000;
	const RENDER_INTERVAL_MS = 2000;
	const SKIRMISH_LIMIT = 25;
	const WIKIS = [
		{ id: "enwiki", name: "English", lang: "en" },
		{ id: "dewiki", name: "German", lang: "de" },
		{ id: "frwiki", name: "French", lang: "fr" },
		{ id: "eswiki", name: "Spanish", lang: "es" },
		{ id: "itwiki", name: "Italian", lang: "it" },
		{ id: "ptwiki", name: "Portuguese", lang: "pt" },
		{ id: "ruwiki", name: "Russian", lang: "ru" },
		{ id: "ukwiki", name: "Ukrainian", lang: "uk" },
		{ id: "plwiki", name: "Polish", lang: "pl" },
		{ id: "nlwiki", name: "Dutch", lang: "nl" },
		{ id: "jawiki", name: "Japanese", lang: "ja" },
		{ id: "zhwiki", name: "Chinese", lang: "zh" },
		{ id: "arwiki", name: "Arabic", lang: "ar" },
		{ id: "fawiki", name: "Persian", lang: "fa" },
		{ id: "hewiki", name: "Hebrew", lang: "he" }
	];

	const els = {
		wiki: document.getElementById("wiki"),
		pause: document.getElementById("pause"),
		announce: document.getElementById("announce"),
		status: document.getElementById("status"),
		announcer: document.getElementById("announcer")
	};
	const tables = {
		wars: makeTable("wars"),
		skirmishes: makeTable("skirmishes")
	};

	let source = null;
	let wiki = WIKIS[0];
	let tracker = createTracker();
	let startedAt = 0;
	let latestEventTime = 0;
	let caughtUp = false;
	let paused = false;
	let announcing = true;
	let knownWars = new Set();
	let announcedCatchUp = false;

	function makeTable(name) {
		const table = document.getElementById(`${name}-table`);
		return { table, body: table.tBodies[0], empty: document.getElementById(`${name}-empty`), rows: new Map() };
	}

	function domain() {
		return `${wiki.lang}.wikipedia.org`;
	}

	function pageUrl(title, params) {
		const encoded = encodeURIComponent(title);
		return params ? `https://${domain()}/w/index.php?title=${encoded}&${params}` : `https://${domain()}/wiki/${encoded}`;
	}

	function displayTitle(title) {
		return title.replace(/_/g, " ");
	}

	function formatTime(ms) {
		return new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
	}

	function announce(message) {
		if (!announcing) return;
		els.announcer.textContent = "";
		setTimeout(() => { els.announcer.textContent = message; }, 100);
	}

	function connect() {
		if (source) source.close();
		tracker = createTracker();
		knownWars = new Set();
		caughtUp = false;
		announcedCatchUp = false;
		latestEventTime = 0;
		startedAt = Date.now() - BACKFILL_MS;
		for (const t of Object.values(tables)) {
			t.rows.clear();
			t.body.replaceChildren();
			t.body.lang = wiki.lang;
		}
		const since = new Date(startedAt).toISOString();
		source = new EventSource(`${STREAM_URL}?since=${encodeURIComponent(since)}`);
		source.onmessage = handleMessage;
		source.onerror = () => {
			els.status.textContent = "Lost the connection to Wikipedia. Trying again…";
		};
		render();
	}

	function handleMessage(message) {
		let event;
		try {
			event = JSON.parse(message.data);
		} catch {
			return;
		}
		if (!event.meta || event.meta.domain === "canary") return;
		const eventTime = Date.parse(event.meta.dt);
		if (eventTime > latestEventTime) latestEventTime = eventTime;
		if (!caughtUp && Date.now() - latestEventTime < CAUGHT_UP_LAG_MS) {
			caughtUp = true;
			render();
		}
		const edit = toEdit(event, wiki.id);
		if (edit) tracker.addEdit(edit);
	}

	function updateStatus() {
		const { edits, reverts } = tracker.totals();
		const minutes = Math.round(Math.min(WINDOW_MS, Date.now() - startedAt) / 60000);
		const counts = `${edits.toLocaleString()} human article edits and ${reverts.toLocaleString()} reverts`;
		if (!latestEventTime) {
			els.status.textContent = `Connecting to ${wiki.name} Wikipedia…`;
		} else if (!caughtUp) {
			els.status.textContent = `Catching up on the last 15 minutes. Loaded up to ${formatTime(latestEventTime)}. ${counts} so far.`;
		} else {
			els.status.textContent = `Watching ${wiki.name} Wikipedia live. ${counts} in the last ${minutes} minutes.`;
		}
	}

	function cell(tr, index) {
		return tr.cells[index];
	}

	function createRow() {
		const tr = document.createElement("tr");
		tr.innerHTML = `<th scope="row"><a></a></th><td class="reverts"><span class="count"></span><span class="heat" aria-hidden="true"></span></td><td></td><td><a></a></td><td class="summary"></td><td><a>History</a></td>`;
		return tr;
	}

	function setText(node, text) {
		if (node.textContent !== text) node.textContent = text;
	}

	function fillRow(tr, page, maxReverts) {
		const articleLink = cell(tr, 0).firstChild;
		setText(articleLink, displayTitle(page.title));
		articleLink.href = pageUrl(page.title);
		setText(cell(tr, 1).querySelector(".count"), String(page.reverts));
		cell(tr, 1).querySelector(".heat").style.setProperty("--heat", page.reverts / maxReverts);
		setText(cell(tr, 2), String(page.people));
		const diffLink = cell(tr, 3).firstChild;
		setText(diffLink, formatTime(page.lastRevert.time));
		diffLink.href = `https://${domain()}/w/index.php?diff=${page.lastRevert.revId}`;
		setText(cell(tr, 4), cleanSummary(page.lastRevert.comment) || "(no summary)");
		cell(tr, 5).firstChild.href = pageUrl(page.title, "action=history");
	}

	function flash(tr) {
		tr.classList.remove("flash");
		void tr.offsetWidth;
		tr.classList.add("flash");
	}

	function updateTable(t, pages) {
		const maxReverts = Math.max(1, ...pages.map(p => p.reverts));
		const keep = new Set();
		pages.forEach((page, index) => {
			let entry = t.rows.get(page.pageId);
			if (!entry) {
				entry = { tr: createRow(), revId: null };
				t.rows.set(page.pageId, entry);
			}
			fillRow(entry.tr, page, maxReverts);
			if (caughtUp && entry.revId !== null && entry.revId !== page.lastRevert.revId) flash(entry.tr);
			entry.revId = page.lastRevert.revId;
			if (t.body.children[index] !== entry.tr) t.body.insertBefore(entry.tr, t.body.children[index] || null);
			keep.add(page.pageId);
		});
		for (const [pageId, entry] of t.rows) {
			if (!keep.has(pageId)) {
				entry.tr.remove();
				t.rows.delete(pageId);
			}
		}
		t.table.hidden = pages.length === 0;
		t.empty.hidden = pages.length > 0;
	}

	function describeWars(wars) {
		return wars.map(w => `${displayTitle(w.title)}, ${w.reverts} reverts by ${w.people} people`).join(". ");
	}

	function announceWars(wars) {
		const fresh = wars.filter(w => !knownWars.has(w.pageId));
		for (const w of wars) knownWars.add(w.pageId);
		if (!caughtUp) return;
		if (!announcedCatchUp) {
			announcedCatchUp = true;
			const count = `${wars.length} edit ${wars.length === 1 ? "war" : "wars"} right now`;
			announce(wars.length ? `Caught up. ${count}: ${describeWars(wars)}.` : `Caught up. ${count}.`);
		} else if (fresh.length) {
			announce(`New edit war: ${describeWars(fresh)}.`);
		}
	}

	function render() {
		const ranked = tracker.ranked(Date.now());
		const wars = ranked.filter(p => p.isWar);
		announceWars(wars);
		if (paused) return;
		updateStatus();
		updateTable(tables.wars, wars);
		updateTable(tables.skirmishes, ranked.filter(p => !p.isWar).slice(0, SKIRMISH_LIMIT));
	}

	for (const w of WIKIS) els.wiki.add(new Option(w.name, w.id));
	els.wiki.addEventListener("change", () => {
		wiki = WIKIS.find(w => w.id === els.wiki.value);
		connect();
	});
	els.pause.addEventListener("click", () => {
		paused = !paused;
		els.pause.setAttribute("aria-pressed", String(paused));
		if (paused) els.status.textContent = "Updates paused. Still listening in the background.";
		else render();
	});
	els.announce.addEventListener("click", () => {
		announcing = !announcing;
		els.announce.setAttribute("aria-pressed", String(announcing));
	});

	setInterval(render, RENDER_INTERVAL_MS);
	connect();
})();
