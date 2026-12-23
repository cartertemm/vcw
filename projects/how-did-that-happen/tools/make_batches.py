"""Shuffle every usable NEISS note once and split the notes into numbered batches.

Usage: python make_batches.py DATA_DIR

DATA_DIR holds neiss1997.tsv and later years. Batches go in DATA_DIR/work/batches.
Leaves out anyone under 18, deaths, repeated notes, and notes read in the pilot.
"""
import random
import sys
from pathlib import Path

BATCH_SIZE = 2500
SHUFFLE_SEED = 20261222
COLUMN_COUNT = 25
AGE, DISPOSITION, NARRATIVE = 2, 13, 21
ADULT_AGE = 18
# Ages of 200 and up are months, for babies.
FIRST_BABY_AGE = 200
DIED = "8"


def clean_note(text):
	text = text.strip()
	if len(text) > 1 and text[0] == text[-1] == '"':
		text = text[1:-1].replace('""', '"')
	return " ".join(text.split())


def read_notes(path):
	year = path.stem.removeprefix("neiss")
	with path.open(encoding="utf-8", errors="replace") as file:
		next(file)
		for line_number, line in enumerate(file, 2):
			row = line.rstrip("\r\n").split("\t")
			if len(row) != COLUMN_COUNT or not row[AGE].isdigit():
				continue
			if not ADULT_AGE <= int(row[AGE]) < FIRST_BABY_AGE or row[DISPOSITION] == DIED:
				continue
			note = clean_note(row[NARRATIVE])
			if note:
				yield f"{year}-{line_number}", note


def main():
	data = Path(sys.argv[1])
	batches = data / "work" / "batches"
	if batches.exists():
		sys.exit(f"{batches} already exists. Making new batches would lose track of what has been read.")
	seen = set()
	for pilot in (data / "work" / "pilot").glob("batch*.txt"):
		seen.update(clean_note(line.split("\t", 1)[1]) for line in pilot.read_text(encoding="utf-8").splitlines())
	lines = []
	for path in sorted(data.glob("neiss*.tsv")):
		for case_id, note in read_notes(path):
			if note not in seen:
				seen.add(note)
				lines.append(f"{case_id}\t{note}\n")
	random.Random(SHUFFLE_SEED).shuffle(lines)
	batches.mkdir()
	starts = range(0, len(lines), BATCH_SIZE)
	for number, start in enumerate(starts, 1):
		(batches / f"{number:04}.txt").write_text("".join(lines[start:start + BATCH_SIZE]), encoding="utf-8", newline="\n")
	print(f"{len(lines)} notes in {len(starts)} batches")


if __name__ == "__main__":
	main()
