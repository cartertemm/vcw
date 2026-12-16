# Score the cities

Follow these steps in this folder (`restaurant-grades/`). Ask the user before step 2 and do not stop after that until step 3 is done.

## 1. Pick the cities

1. List `raw/*.done`. Each one is a city that finished fetching. Its inspections are in `raw/<slug>.jsonl`, one JSON object per line.
2. A city needs scoring when `data/<slug>.json` does not exist or is older than `raw/<slug>.jsonl`.
3. Show the user a table: slug, inspection count (`wc -l`), needs scoring or not. Ask which to score. The default is all that need it.

## 2. Score each city

Start one helper agent per city, up to 8 at a time. Give each helper everything under "Helper instructions" with `<slug>` filled in. Tell it the city name, state and whether the city has inspector notes (`hasNotes` in `sources/*.js`).

## 3. Finish

1. When every helper is done, run `npm run build`. If it rejects a file, it names the file and the field. Send that city to a new helper with the error.
2. Put all scores side by side. If two cities look scored on different scales (for example, one helper gave 70 for problems another called 40), send the odd one back to a helper with the other city's numbers and ask it to rescore. Then build again.
3. Run `npm test`.
4. Show the user a table: city, score, short.

## Helper instructions

You score one city, `<slug>`, for a page that ranks cities by how gross their restaurant inspections were over the last year. It is a fun side project, not a health report.

Each line of `raw/<slug>.jsonl` is one inspection: `id`, `restaurant`, `address`, `date`, `score`, `result`, `violations` (`text`, `severity`), `notes` (the inspector's own words).

### Count

Use quick `node -e` one-liners for counts:

- `inspections`: number of lines.
- `restaurants`: number of distinct restaurant plus address.
- `violations`: total violations.
- `pestShare`: share of inspections whose violations or notes mention live or dead roaches, mice, rats, rodents, droppings, flies in food areas, or other vermin.
- `from` and `to`: first and last date.

### Read

If the file has 2,000 lines or fewer, read all of it. If it has more, make a random sample of 2,000 lines with a fixed seed and read that, in chunks of 500 lines. Also search the whole file for the worst words (roach, mice, mouse, rat, rodent, droppings, feces, sewage, vomit, sick, ill, mold, slime, maggot, closed, closure, imminent) and read those lines too, so the worst notes come from the whole city.

### Judge

Sort what you find into three levels:

- **Worst:** pests seen (live, dead or droppings), sick workers, sewage or backed up drains, no hot water, food from unsafe sources, mold or slime on food or ice machines, closures.
- **Bad:** food held at the wrong temperature, raw food stored over ready to eat food, bare hands on ready to eat food, dirty food contact surfaces, no sanitizer, no soap or paper towels at the hand sink.
- **Minor:** paperwork, labels, date marks, floors, walls, lights, missing thermometers.

Score from 0 to 100, higher is grosser, using the share of inspections with a worst level problem:

| Worst share | Score |
|---|---|
| under 2% | 0 to 20 |
| 2% to 5% | 21 to 40 |
| 5% to 10% | 41 to 60 |
| 10% to 20% | 61 to 80 |
| over 20% | 81 to 100 |

Inside the band, move up when bad level problems are common and when the worst notes are nastier than usual, and down when they are rare and mild. Cities that only use standard violation phrases are scored the same way from the phrases.

### Write

Write `data/<slug>.json`:

```json
{
	"slug": "<slug>",
	"name": "<City>",
	"state": "<ST>",
	"hasNotes": true,
	"from": "YYYY-MM-DD",
	"to": "YYYY-MM-DD",
	"inspections": 0,
	"restaurants": 0,
	"violations": 0,
	"pestShare": 0.0,
	"score": 0,
	"short": "One short sentence for the ranking table.",
	"summary": "Two or three sentences about what inspectors kept finding.",
	"worstNotes": [{ "restaurant": "", "date": "YYYY-MM-DD", "note": "" }],
	"worstRestaurants": [{ "restaurant": "", "address": "", "inspections": 0, "why": "" }]
}
```

- `worstNotes`: the 10 worst notes in the city. Quote the note as written in the file (you may cut it to the worst part, and mark cuts with "..."). For cities without notes, use the violation text.
- `worstRestaurants`: the 10 places with the worst record over the year. `inspections` is how many inspections they had in the file. `why` is one short sentence.
- Every restaurant, date and note must come from the file. Do not make anything up.
- Writing style for `short`, `summary` and `why`: informal and short, like a person telling a friend. No jokes. No clinical words like "establishment", "noncompliance" or "observed". Do not mention the score number. Do not say "this city" over and over; use the city's name.

When done, reply with the score, the worst share you found, and the `short` line.
