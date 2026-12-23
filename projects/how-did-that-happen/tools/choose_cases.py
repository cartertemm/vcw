"""Rank the judged finalists and split the best ones into sets for rewriting.

Usage: python choose_cases.py DATA_DIR ROUND

A case is dropped if either judge scored it 0, or if the average is under LOWEST_SCORE. It is nsfw if either judge said so.
Only a few cases can share an object, which keeps the packs varied.
"""
import csv
import sys
from collections import Counter, defaultdict
from pathlib import Path

LOWEST_SCORE = 4.5
WANTED = {"clean": 880, "nsfw": 220}
MOST_PER_OBJECT = {"clean": 8, "nsfw": 12}
SET_SIZE = 50
SAMPLE = {"clean": 16, "nsfw": 4}


def read_judges(finals, known):
	scores = defaultdict(list)
	for path in sorted(finals.glob("[ab][0-9][0-9].tsv")):
		for line in path.read_text(encoding="utf-8").splitlines():
			fields = line.split("\t")
			if len(fields) == 4 and fields[0] in known and fields[1] in WANTED and fields[2].isdigit():
				scores[fields[0]].append((int(fields[2]), fields[1], fields[3].strip()))
			else:
				print(f"{path.name} skipped: {line[:80]}")
	return scores


def main():
	folder = Path(sys.argv[1]) / "work" / f"round{int(sys.argv[2])}"
	finals, writing = folder / "finals", folder / "writing"
	with open(finals / "finalists.tsv", encoding="utf-8", newline="") as file:
		notes = {row[0]: row[4] for row in csv.reader(file, delimiter="\t")}
	ranked = []
	for case_id, votes in read_judges(finals, notes).items():
		if len(votes) == 2 and all(score for score, _, _ in votes) and sum(vote[0] for vote in votes) / 2 >= LOWEST_SCORE:
			pack = "nsfw" if any(vote[1] == "nsfw" for vote in votes) else "clean"
			ranked.append((sum(vote[0] for vote in votes) / 2, case_id, pack, max(votes)[2]))
	ranked.sort(key=lambda case: (-case[0], case[1]))
	chosen, used = {pack: [] for pack in WANTED}, Counter()
	for score, case_id, pack, thing in ranked:
		kind = (pack, thing.lower().split()[-1].rstrip("s"))
		if len(chosen[pack]) < WANTED[pack] and used[kind] < MOST_PER_OBJECT[pack]:
			used[kind] += 1
			chosen[pack].append((case_id, pack, thing, notes[case_id]))
			lowest = score
	writing.mkdir()
	sample = []
	for pack, cases in chosen.items():
		step = len(cases) // SAMPLE[pack]
		sample += cases[::step][:SAMPLE[pack]]
	rest = [case for cases in chosen.values() for case in cases if case not in sample]
	sets = [sample] + [rest[start:start + SET_SIZE] for start in range(0, len(rest), SET_SIZE)]
	for number, cases in enumerate(sets):
		(writing / f"{number:02}.txt").write_text("".join("\t".join(case) + "\n" for case in cases), encoding="utf-8")
	print(f"{len(ranked)} scored high enough, chose", {pack: len(cases) for pack, cases in chosen.items()}, f"in {len(sets)} sets")
	print("last score taken", lowest)


if __name__ == "__main__":
	main()
