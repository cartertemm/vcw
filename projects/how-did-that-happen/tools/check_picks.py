"""Check the picks files and show which batches still need reading.

Usage: python check_picks.py DATA_DIR LAST_BATCH

A batch is done when DATA_DIR/work/picks has a file with its number.
Lines with a mistyped id or a missing field are reported and skipped.
"""
import json
import sys
from collections import Counter
from pathlib import Path

PACKS = {"clean", "nsfw"}


def read_picks(work, number):
	"""Return the good picks in a batch as (id, pack, score, thing, note), and the bad lines."""
	name = f"{number:04}"
	batch = (work / "batches" / f"{name}.txt").read_text(encoding="utf-8")
	notes = dict(line.split("\t", 1) for line in batch.splitlines())
	good, bad = [], []
	for line in (work / "picks" / f"{name}.tsv").read_text(encoding="utf-8").splitlines():
		fields = line.split("\t")
		if len(fields) == 4 and fields[0] in notes and fields[1] in PACKS and fields[2].isdigit() and fields[3].strip():
			good.append((fields[0], fields[1], int(fields[2]), fields[3].strip(), notes[fields[0]]))
		else:
			bad.append(line)
	return good, bad


def main():
	work, last = Path(sys.argv[1]) / "work", int(sys.argv[2])
	missing, scores = [], Counter()
	for number in range(1, last + 1):
		if not (work / "picks" / f"{number:04}.tsv").exists():
			missing.append(number)
			continue
		good, bad = read_picks(work, number)
		for line in bad:
			print(f"{number:04} skipped: {line[:80]}")
		scores.update((pack, score) for _, pack, score, _, _ in good)
	print(f"done {last - len(missing)} of {last}")
	print("missing", json.dumps(missing))
	for pack in sorted(PACKS):
		print(pack, {score: scores[pack, score] for score in range(10, 0, -1) if scores[pack, score]})


if __name__ == "__main__":
	main()
