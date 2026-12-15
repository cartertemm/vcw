(function () {
	const WINDOW_MS = 60 * 60 * 1000;
	const WAR_MIN_REVERTS = 3;
	const WAR_MIN_PEOPLE = 2;
	const ARTICLE_NAMESPACE = 0;
	const REVERT_SUMMARY = /^\s*(undid revision|undo revision|reverted|reverting|restored revision|revert|rv|rvv)\b/i;

	function isRevertSummary(comment) {
		return REVERT_SUMMARY.test(comment || "");
	}

	function cleanSummary(comment) {
		return (comment || "")
			.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1")
			.replace(/\[\[([^\]]*)\]\]/g, "$1")
			.replace(/\/\*\s*(.*?)\s*\*\//g, (match, section) => section ? `${section}:` : "")
			.replace(/\s+/g, " ")
			.trim();
	}

	function toEdit(event, wikiId) {
		if (event.wiki_id !== wikiId || event.page_change_kind !== "edit") return null;
		if (!event.page || event.page.namespace_id !== ARTICLE_NAMESPACE) return null;
		if (!event.performer || event.performer.is_bot) return null;
		const revision = event.revision || {};
		const prior = (event.prior_state && event.prior_state.revision) || {};
		return {
			pageId: event.page.page_id,
			title: event.page.page_title,
			user: event.performer.user_text,
			revId: revision.rev_id,
			sha: revision.rev_sha1,
			priorSha: prior.rev_sha1,
			comment: revision.comment || "",
			time: Date.parse(revision.rev_dt || event.dt)
		};
	}

	function createTracker() {
		const pages = new Map();

		function addEdit(edit) {
			let page = pages.get(edit.pageId);
			if (!page) {
				page = { pageId: edit.pageId, title: edit.title, edits: [] };
				pages.set(edit.pageId, page);
			}
			const knownShas = page.edits.map(e => e.priorSha);
			const isRevert = knownShas.includes(edit.sha) || isRevertSummary(edit.comment);
			page.title = edit.title;
			page.edits.push({ ...edit, isRevert });
			return isRevert;
		}

		function prune(now) {
			for (const [pageId, page] of pages) {
				page.edits = page.edits.filter(e => now - e.time <= WINDOW_MS);
				if (page.edits.length === 0) pages.delete(pageId);
			}
		}

		function summarize(page) {
			const reverts = page.edits.filter(e => e.isRevert);
			const people = new Set(page.edits.map(e => e.user)).size;
			const last = reverts[reverts.length - 1];
			return {
				pageId: page.pageId,
				title: page.title,
				reverts: reverts.length,
				people,
				lastRevert: last,
				isWar: reverts.length >= WAR_MIN_REVERTS && people >= WAR_MIN_PEOPLE
			};
		}

		function ranked(now) {
			prune(now);
			return [...pages.values()]
				.map(summarize)
				.filter(s => s.reverts > 0)
				.sort((a, b) => b.reverts - a.reverts || b.lastRevert.time - a.lastRevert.time);
		}

		function totals() {
			let edits = 0;
			let reverts = 0;
			for (const page of pages.values()) {
				edits += page.edits.length;
				reverts += page.edits.filter(e => e.isRevert).length;
			}
			return { edits, reverts };
		}

		return { addEdit, ranked, totals };
	}

	globalThis.Wars = { WINDOW_MS, WAR_MIN_REVERTS, WAR_MIN_PEOPLE, isRevertSummary, cleanSummary, toEdit, createTracker };
})();
