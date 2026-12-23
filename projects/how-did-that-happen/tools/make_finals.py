"""Gather the best picks into sets for a second round of judging.

Usage: python make_finals.py DATA_DIR ROUND FIRST_BATCH LAST_BATCH

Each round has its own folder, DATA_DIR/work/roundN. Start a round at the first
batch the last round did not use. Round 1 also takes the pilot picks.

Every finalist lands in one set of round a and one set of round b, in a
different order, so two judges score it. The first score is left out.
"""
import csv
import random
import sys
from pathlib import Path

from check_picks import read_picks

LOWEST_SCORE = {"clean": 7, "nsfw": 6}
SET_SIZE = 400
SEEDS = {"a": 1, "b": 2}


def read_pilot(work):
	for path in sorted((work / "pilot").glob("sonnet*.tsv")):
		for line in path.read_text(encoding="utf-8").splitlines():
			case_id, pack, score, thing, note = line.split("\t", 4)
			yield case_id, pack, int(score), thing, note


def main():
	work = Path(sys.argv[1]) / "work"
	round_number, first, last = map(int, sys.argv[2:5])
	finals = work / f"round{round_number}" / "finals"
	finals.mkdir(parents=True)
	picks = list(read_pilot(work)) if round_number == 1 else []
	for number in range(first, last + 1):
		picks += read_picks(work, number)[0]
	finalists = [pick for pick in picks if pick[2] >= LOWEST_SCORE[pick[1]]]
	with open(finals / "finalists.tsv", "w", encoding="utf-8", newline="") as file:
		csv.writer(file, delimiter="\t").writerows(finalists)
	for judge, seed in SEEDS.items():
		order = finalists[:]
		random.Random(seed).shuffle(order)
		for start in range(0, len(order), SET_SIZE):
			lines = [f"{case_id}\t{pack}\t{thing}\t{note}" for case_id, pack, _, thing, note in order[start:start + SET_SIZE]]
			name = f"{judge}{start // SET_SIZE + 1:02}.txt"
			(finals / name).write_text("\n".join(lines) + "\n", encoding="utf-8")
	print(f"{len(finalists)} finalists, {-(-len(finalists) // SET_SIZE)} sets for each judge")


if __name__ == "__main__":
	main()
