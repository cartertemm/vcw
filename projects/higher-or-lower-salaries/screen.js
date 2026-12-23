export function showScreen(container, { heading, body = [], buttons }) {
	const title = document.createElement("h2");
	title.tabIndex = -1;
	title.textContent = heading;
	const buttonElements = buttons.map(({ label, onClick }) => {
		const button = document.createElement("button");
		button.type = "button";
		button.textContent = label;
		button.addEventListener("click", onClick);
		return button;
	});
	container.replaceChildren(title, ...body, ...buttonElements);
	title.focus();
}

export function paragraph(text) {
	const element = document.createElement("p");
	element.textContent = text;
	return element;
}
