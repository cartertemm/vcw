# Group Trivia

A trivia game for parties. Play solo, or split into teams and let a host run the game.

To play, open `index.html` in a browser. There's nothing to install.

## Edit the questions

All questions are in `questions.csv`. After you change it, rebuild the game data:

```
python tools/build_data.py
```

To add a batch of questions from another CSV file with the same columns:

```
python tools/add_questions.py batch.csv
python tools/build_data.py
```

Both scripts stop and list the problems if any question is broken or repeated.

## Run the tests

```
npm test
```

## License

Some questions come from [Open Trivia DB](https://opentdb.com/), which uses the [Creative Commons Attribution-ShareAlike 4.0 license](https://creativecommons.org/licenses/by-sa/4.0/). They were regrouped into new categories, and some were edited or removed. `questions.csv`, `data.js`, and `OpenTDB.csv` use that same license.

The code is in the public domain, like the rest of this repository.
