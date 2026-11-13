# Personal Income Spending Flowchart

An interactive, accessible version of the Personal Income Spending Flowchart from the [r/personalfinance wiki](https://www.reddit.com/r/personalfinance/wiki/commontopics/), for the United States and Canada.

The original chart exists only as an image, so a screen reader user gets nothing from it. This page is a demonstration of how to make a flowchart like it accessible.

## Usage

Open `index.html` in any modern browser. There is no build step and nothing to install.

1. Pick your country.
2. Use **Walk through** to go one box at a time. Answer Yes or No at each question, or press Next at each step.
3. Use **Full chart** to read every box at once. Each box lists where it goes and where it comes from, as links.

## How the flowchart is made accessible

- Two text views of the same data: a step-by-step walk-through and a full outline grouped by phase.
- Every arrow is a link or a button with a text label (Next, Yes, No).
- Each box in the full chart lists its incoming arrows as well as its outgoing ones, so you can trace the chart backward.
- Focus moves to the new box heading on every move, so a screen reader reads it right away.
- Phase colors are always paired with the phase name in text.
- Tabs follow the ARIA tabs pattern, with arrow key, Home, and End support.
- The original image is still there for sighted users, with alt text that points to the text views.

## Files

- `index.html`: the page.
- `data-us.js`, `data-ca.js`: the boxes and arrows for each country, copied word for word from the images.
- `check-data.js`: checks that every arrow points to a real box and every box can be reached. Run `node check-data.js`.

## Credits

Original chart created by /u/atlasvoid in 2016, based on a flowchart created by /u/beached89.
