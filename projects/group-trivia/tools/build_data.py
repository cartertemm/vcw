import csv
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
QUESTIONS_PATH = ROOT / "questions.csv"
DATA_PATH = ROOT / "data.js"
COLUMNS = ["category", "difficulty", "type", "needs_choices", "question", "correct_answer", "incorrect_answers", "source"]
CATEGORIES = [
	"Movies, TV and Comics",
	"Games",
	"History, Politics and Myths",
	"Science, Animals and Math",
	"General and Celebrities",
	"Music",
	"Tech and Vehicles",
	"Geography",
	"Art and Books",
	"Sports",
	"Food and Drink",
	"NSFW",
]
DIFFICULTIES = ["basic", "intermediate", "advanced"]
SOURCES = ["opentdb", "generated", "spreadsheet", "original"]
WRONG_ANSWER_COUNTS = {"multiple": 3, "boolean": 1}
SEPARATOR = " | "
NEAR_DUPLICATE_SIMILARITY = 0.75


def normalize(text):
	return " ".join(text.casefold().split())


def read_questions(path):
	with open(path, encoding="utf-8-sig", newline="") as f:
		return list(csv.DictReader(f))


def write_questions(path, rows, mode="w"):
	with open(path, mode, encoding="utf-8-sig", newline="") as f:
		writer = csv.DictWriter(f, COLUMNS)
		writer.writeheader()
		writer.writerows(rows)


def find_row_errors(row):
	if list(row) != COLUMNS or None in row.values():
		return ["wrong columns"]
	errors = []
	allowed = {
		"category": CATEGORIES,
		"difficulty": DIFFICULTIES,
		"type": list(WRONG_ANSWER_COUNTS),
		"needs_choices": ["yes", "no"],
		"source": SOURCES,
	}
	for column, values in allowed.items():
		if row[column] not in values:
			errors.append(f"unknown {column}: {row[column]}")
	wrong = [normalize(answer) for answer in row["incorrect_answers"].split(SEPARATOR)]
	correct = normalize(row["correct_answer"])
	if not row["question"].strip() or not correct or not all(wrong):
		errors.append("missing question or answer")
	if correct in wrong:
		errors.append("correct answer is also a wrong answer")
	if len(set(wrong)) != len(wrong):
		errors.append("repeated wrong answer")
	if len(wrong) != WRONG_ANSWER_COUNTS.get(row["type"], len(wrong)):
		errors.append(f"{len(wrong)} wrong answers")
	if row["type"] == "boolean" and {correct, *wrong} != {"true", "false"}:
		errors.append("answers must be True and False")
	return errors


def find_errors(rows):
	errors = []
	seen = set()
	for line, row in enumerate(rows, start=2):
		errors += [f"line {line}: {error}" for error in find_row_errors(row)]
		key = normalize(row.get("question") or "")
		if key in seen:
			errors.append(f"line {line}: duplicate question: {key}")
		seen.add(key)
	return errors


def find_near_duplicates(rows):
	by_answer = defaultdict(list)
	pairs = []
	for index, row in enumerate(rows):
		if row["type"] == "boolean":
			continue
		words = set(re.findall(r"\w+", row["question"].casefold()))
		group = by_answer[normalize(row["correct_answer"])]
		for other_index, other_words in group:
			if len(words & other_words) >= NEAR_DUPLICATE_SIMILARITY * len(words | other_words):
				pairs.append((other_index, index))
				break
		group.append((index, words))
	return pairs


def to_entry(row):
	return {
		"id": hashlib.sha1(normalize(row["question"]).encode()).hexdigest()[:10],
		"category": row["category"],
		"difficulty": row["difficulty"],
		"type": row["type"],
		"needsChoices": row["needs_choices"] == "yes",
		"question": row["question"].strip(),
		"answer": row["correct_answer"].strip(),
		"wrong": [answer.strip() for answer in row["incorrect_answers"].split(SEPARATOR)],
	}


def main():
	rows = read_questions(QUESTIONS_PATH)
	errors = find_errors(rows)
	if errors:
		sys.exit("\n".join(errors))
	rows.sort(key=lambda row: CATEGORIES.index(row["category"]))
	entries = ",\n".join(json.dumps(to_entry(row), ensure_ascii=False) for row in rows)
	DATA_PATH.write_text(f"globalThis.TRIVIA_QUESTIONS = [\n{entries}\n];\n", encoding="utf-8", newline="\n")
	counts = Counter((row["category"], row["difficulty"]) for row in rows)
	for category in CATEGORIES:
		by_difficulty = [counts[category, difficulty] for difficulty in DIFFICULTIES]
		print(f"{category}: {sum(by_difficulty)} {dict(zip(DIFFICULTIES, by_difficulty))}")
	print(f"Wrote {len(rows)} questions")


if __name__ == "__main__":
	main()
