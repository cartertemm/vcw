# How Did That Happen?

A guessing game made from real emergency room notes. You get what happened with one object missing, and you guess the object.

> A patient was hit by a golf cart that was being driven by ___. He broke his lower right arm.

It was his dog.

## How to play

1. Pick Clean or NSFW.
2. Pick how you want to play:
	- **Pick from four** gives you four choices and keeps score.
	- **Shout it out** has no choices. Read the case to the group, let everyone yell, then tap **Reveal**.
3. Tap **Start**.

After each case you see the original note, along with when and where it happened, the injury, and what happened next, if the hospital recorded it.

You won't see a case twice until you've gone through the whole pack. The game remembers where you were in your browser, and nothing is sent anywhere.

## Where the cases come from

The notes are from the [National Electronic Injury Surveillance System](https://www.cpsc.gov/Research--Statistics/NEISS-Injury-Data) (NEISS), which the US Consumer Product Safety Commission runs. Staff at about 100 emergency rooms write up injuries that involve everyday products. The cases here are from 1997 to 2025.

An AI did the reading. It went through about 2.2 million notes, picked the funny ones, and rewrote them in plain English with three wrong answers each. A second AI checked every rewrite against its note. Mistakes can still get through, which is why the original is always shown. Race has been removed from the notes.

There are no cases about anyone under 18, deaths, assault, self-harm, overdoses, or lasting serious harm.

An object showing up in a note doesn't mean it was unsafe or that it caused the injury.

## Run it locally

Open `index.html` in your browser. There's nothing to install or build.

To run the tests, you need Node.js:

```
npm test
```

## Add more cases

About 3.3 million notes haven't been read yet. The scripts in `tools` keep track of which ones have, and need Python 3. `DATA_DIR` is a folder with the yearly NEISS files, named `neiss1997.tsv` and so on.

1. `make_batches.py DATA_DIR` shuffles the notes and splits them into numbered batches. You only do this once.
2. Have an AI follow `pick-brief.md` for each batch. `check_picks.py DATA_DIR LAST_BATCH` shows which batches are left.
3. `make_finals.py DATA_DIR ROUND FIRST_BATCH LAST_BATCH` gathers the best picks from the new batches. Rounds 1 and 2 used batches 1 to 880, so start round 3 at 881. Have two AIs score each set with `judge-brief.md`.
4. `choose_cases.py DATA_DIR ROUND` keeps the winners. Have one AI write the questions with `write-brief.md`, and another check them with `check-brief.md`.
5. `build_cases.py DATA_DIR` writes `cases/clean.js` and `cases/nsfw.js` from every round. To remove a case, change its line in the `.checks.jsonl` file to `{"id": "...", "ok": false, "problem": "why", "drop": true}` and build again.
