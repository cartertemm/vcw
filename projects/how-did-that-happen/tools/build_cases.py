"""Build cases/clean.js and cases/nsfw.js from the checked questions.

Usage: python build_cases.py DATA_DIR

The checker's correction replaces the question. The original note and the
extra details come straight from the raw NEISS files, never from the AI.
The only change to a note is that race is removed.
"""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

from case_details import describe
from make_batches import clean_note

MOST = {"clean": 800, "nsfw": 200}
NARRATIVE = 21
RACE = re.compile(
	r"((?:\b|(?<=\d))Y\.?/?O\.?\s?)(?:HISP |[WBHA][ /]?)(?=(?:FE)?MALE\b|[MF]\b)"
	r"|\b(?:WHITE|BLACK|HISPANIC|ASIAN) (?=(?:FE)?MALE\b)"
)
CASES = Path(__file__).parent.parent / "cases"


def read_json_lines(path):
	return {item["id"]: item for item in map(json.loads, path.read_text(encoding="utf-8").splitlines())}


def read_questions(work):
	for path in sorted(work.glob("round*/writing/*.checks.jsonl")):
		writing, name = path.parent, path.name.split(".")[0]
		questions, checks = read_json_lines(writing / f"{name}.questions.jsonl"), read_json_lines(path)
		for line in (writing / f"{name}.txt").read_text(encoding="utf-8").splitlines():
			case_id, pack = line.split("\t")[:2]
			question, check = questions.get(case_id), checks.get(case_id)
			if not question or "skip" in question or not check or check.get("drop"):
				print("left out", case_id, (question or {}).get("skip") or (check or {}).get("problem") or "not written or not checked")
				continue
			yield case_id, pack, question if check["ok"] else {**question, **check}


def read_rows(data, ids):
	wanted = defaultdict(set)
	for case_id in ids:
		year, line = case_id.split("-")
		wanted[year].add(int(line))
	rows = {}
	for year, lines in wanted.items():
		with open(data / f"neiss{year}.tsv", encoding="utf-8", errors="replace") as file:
			for number, line in enumerate(file, 1):
				if number in lines:
					rows[f"{year}-{number}"] = line.rstrip("\r\n").split("\t")
	return rows


def hide_race(note):
	return RACE.sub(lambda match: match[1] or "", note)


def main():
	data = Path(sys.argv[1])
	questions = list(read_questions(data / "work"))
	rows = read_rows(data, [case_id for case_id, _, _ in questions])
	packs = {pack: [] for pack in MOST}
	for case_id, pack, question in questions:
		if len(packs[pack]) == MOST[pack]:
			continue
		row = rows[case_id]
		packs[pack].append({
			"id": case_id,
			"year": int(case_id.split("-")[0]),
			"text": question["text"],
			"answer": question["answer"],
			"wrong": question["wrong"],
			"note": hide_race(clean_note(row[NARRATIVE])),
			"details": describe(row),
		})
	for pack, cases in packs.items():
		lines = "".join(f"\t{json.dumps(case, ensure_ascii=False)},\n" for case in cases)
		(CASES / f"{pack}.js").write_text(f"const {pack}Cases = [\n{lines}];\n", encoding="utf-8", newline="\n")
		print(pack, len(cases))


if __name__ == "__main__":
	main()
