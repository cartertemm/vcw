# Higher or Lower: Salaries

Two public jobs, each from a real city or state payroll. Pick the one that pays more. Does a drawbridge operator in Chicago make more than a prison teacher in Vermont?

Works with a keyboard and with screen readers. Every new screen moves focus to a heading with the question or the result, and the buttons come right after it.

## Modes

- Classic: no time limit, and a wrong answer doesn't end the game.
- Duel: one wrong pick ends the game.
- Survival: you start with 30 seconds. Right answers add 1 second and wrong answers cost 3.

## Run it

Open `index.html` from any web server. For example:

```
python -m http.server
```

Then go to http://localhost:8000/.

## The data

Each salary is the median base pay for full-time workers with that job title, without overtime. Only titles with 10 or more workers count. The game doesn't include anyone's name. The two jobs in a round are always at least 10% apart.

- [New York City](https://data.cityofnewyork.us/d/k397-673e)
- [Chicago](https://data.cityofchicago.org/d/xzkq-xp2w)
- [Cincinnati](https://data.cincinnati-oh.gov/d/wmj4-ygbf)
- [Oregon](https://data.oregon.gov/d/4cmg-5yp4)
- [Vermont](https://data.vermont.gov/d/jgqy-2smf)

`tools/job-names.json` lists the jobs in the game and turns payroll titles like "POLICE OFFICER/EXPLSV DETECT K9 HNDLR" into plain English. To see every title you could add, run `npm run fetch -- --list`. To update the salaries, run `npm run fetch`, which rewrites `jobs.js`.

## Tests

```
npm test
```
