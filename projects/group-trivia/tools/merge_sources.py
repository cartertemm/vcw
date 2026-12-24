import csv
import re

from build_data import QUESTIONS_PATH, ROOT, SEPARATOR, WRONG_ANSWER_COUNTS, find_near_duplicates, normalize, write_questions

SOURCE_FILES = {"opentdb": "OpenTDB.csv", "generated": "Generated.csv"}
CATEGORY_MAP = {
	"Entertainment: Film": "Movies, TV and Comics",
	"Entertainment: Television": "Movies, TV and Comics",
	"Entertainment: Cartoon & Animations": "Movies, TV and Comics",
	"Entertainment: Japanese Anime & Manga": "Movies, TV and Comics",
	"Entertainment: Comics": "Movies, TV and Comics",
	"Entertainment: Musicals & Theatres": "Movies, TV and Comics",
	"Entertainment: Video Games": "Games",
	"Entertainment: Board Games": "Games",
	"History": "History, Politics and Myths",
	"Politics": "History, Politics and Myths",
	"Mythology": "History, Politics and Myths",
	"Science & Nature": "Science, Animals and Math",
	"Animals": "Science, Animals and Math",
	"Science: Mathematics": "Science, Animals and Math",
	"General Knowledge": "General and Celebrities",
	"Celebrities": "General and Celebrities",
	"Entertainment: Music": "Music",
	"Science: Computers": "Tech and Vehicles",
	"Science: Gadgets": "Tech and Vehicles",
	"Vehicles": "Tech and Vehicles",
	"Geography": "Geography",
	"Art": "Art and Books",
	"Entertainment: Books": "Art and Books",
	"Sports": "Sports",
}
DIFFICULTY_MAP = {"easy": "basic", "medium": "intermediate", "hard": "advanced"}
NEEDS_CHOICES = re.compile(r"\b(these|following|below|which of|not|isn['’]t|wasn['’]t|except|closest to)\b", re.IGNORECASE)


def convert(row, source):
	wrong = row["Incorrect Answers"].split(SEPARATOR)[:WRONG_ANSWER_COUNTS[row["Type"]]]
	needs_choices = row["Type"] == "multiple" and NEEDS_CHOICES.search(row["Question"])
	return {
		"category": CATEGORY_MAP[row["Category"]],
		"difficulty": DIFFICULTY_MAP[row["Difficulty"]],
		"type": row["Type"],
		"needs_choices": "yes" if needs_choices else "no",
		"question": row["Question"].strip(),
		"correct_answer": row["Correct Answer"].strip(),
		"incorrect_answers": SEPARATOR.join(answer.strip() for answer in wrong),
		"source": source,
	}


def main():
	unique = {}
	for source, filename in SOURCE_FILES.items():
		with open(ROOT / filename, encoding="utf-8-sig", newline="") as f:
			for row in csv.DictReader(f):
				unique.setdefault(normalize(row["Question"]), convert(row, source))
	rows = list(unique.values())
	repeats = {later for _, later in find_near_duplicates(rows)}
	kept = [row for index, row in enumerate(rows) if index not in repeats]
	write_questions(QUESTIONS_PATH, kept, mode="x")
	print(f"Wrote {len(kept)} questions, dropped {len(repeats)} near duplicates")


if __name__ == "__main__":
	main()
