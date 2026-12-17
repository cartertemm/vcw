(function () {
	"use strict";

	const grades = window.GRADES || [];
	const byScore = grades.slice();
	const rankBySlug = new Map(byScore.map((city, index) => [city.slug, index + 1]));
	const numberFormat = new Intl.NumberFormat("en-US");
	const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
	const SORTS = {
		score: { caption: "Grossest first", order: () => byScore },
		name: { caption: "By city name, A to Z", order: () => grades.slice().sort((a, b) => a.name.localeCompare(b.name)) }
	};

	function el(tag, attributes, ...children) {
		const node = document.createElement(tag);
		for (const [name, value] of Object.entries(attributes || {})) node.setAttribute(name, value);
		for (const child of children) node.append(child);
		return node;
	}

	function formatDate(iso) {
		return dateFormat.format(new Date(`${iso}T00:00:00Z`));
	}

	function percent(share) {
		return `${(share * 100).toFixed(1)}%`;
	}

	function cityLabel(city) {
		return `${city.name}, ${city.state}`;
	}

	function headingId(city) {
		return `city-${city.slug}`;
	}

	function scoreCell(score) {
		const bar = el("span", { class: "bar", "aria-hidden": "true", style: `--score: ${score}` });
		return el("td", { class: "score" }, bar, String(score));
	}

	function renderRanking(sortKey) {
		const sort = SORTS[sortKey];
		const rows = sort.order().map(city => el("tr", {},
			el("td", {}, String(rankBySlug.get(city.slug))),
			el("th", { scope: "row" }, el("a", { href: `#${headingId(city)}` }, cityLabel(city))),
			scoreCell(city.score),
			el("td", {}, numberFormat.format(city.inspections)),
			el("td", {}, percent(city.pestShare)),
			el("td", {}, city.short)
		));
		document.getElementById("ranking-body").replaceChildren(...rows);
		document.getElementById("ranking-caption").textContent = sort.caption;
		for (const button of document.querySelectorAll("[data-sort]")) button.setAttribute("aria-pressed", String(button.dataset.sort === sortKey));
	}

	function table(label, headers, rows) {
		return el("table", { "aria-labelledby": label },
			el("thead", {}, el("tr", {}, ...headers.map(header => el("th", { scope: "col" }, header)))),
			el("tbody", {}, ...rows)
		);
	}

	function statsLine(city) {
		const parts = [
			`Score ${city.score} of 100.`,
			`${numberFormat.format(city.inspections)} inspections at ${numberFormat.format(city.restaurants)} places, ${formatDate(city.from)} to ${formatDate(city.to)}.`,
			`Pests in ${percent(city.pestShare)} of inspections.`
		];
		if (!city.hasNotes) parts.push(`${city.name} only uses standard violation phrases, so there are no inspector notes.`);
		return parts.join(" ");
	}

	function renderCity(city) {
		const id = headingId(city);
		const notesId = `${id}-notes`;
		const placesId = `${id}-places`;
		return el("section", { class: "city" },
			el("h2", { id, tabindex: "-1" }, cityLabel(city)),
			el("p", {}, city.summary),
			el("p", { class: "stats" }, statsLine(city)),
			el("h3", { id: notesId }, city.hasNotes ? "Worst notes" : "Worst violations"),
			table(notesId, ["Restaurant", "Date", city.hasNotes ? "Note" : "Violation"], city.worstNotes.map(item => el("tr", {},
				el("td", {}, item.restaurant),
				el("td", {}, formatDate(item.date)),
				el("td", {}, item.note)
			))),
			el("h3", { id: placesId }, "Worst restaurants"),
			table(placesId, ["Restaurant", "Address", "Inspections", "Why"], city.worstRestaurants.map(item => el("tr", {},
				el("td", {}, item.restaurant),
				el("td", {}, item.address),
				el("td", {}, String(item.inspections)),
				el("td", {}, item.why)
			)))
		);
	}

	function setUpPicker() {
		const picker = document.getElementById("city-picker");
		const sorted = grades.slice().sort((a, b) => a.name.localeCompare(b.name));
		picker.append(...sorted.map(city => el("option", { value: city.slug }, cityLabel(city))));
		document.getElementById("city-form").addEventListener("submit", event => {
			event.preventDefault();
			const city = grades.find(item => item.slug === picker.value);
			if (!city) return;
			const heading = document.getElementById(headingId(city));
			heading.scrollIntoView({ block: "start" });
			heading.focus();
		});
	}

	for (const button of document.querySelectorAll("[data-sort]")) {
		button.addEventListener("click", () => renderRanking(button.dataset.sort));
	}
	renderRanking("score");
	document.getElementById("cities").replaceChildren(...byScore.map(renderCity));
	setUpPicker();
})();
