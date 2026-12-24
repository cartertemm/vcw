import sys

from build_data import QUESTIONS_PATH, find_errors, find_near_duplicates, read_questions, write_questions


def main(batch_paths):
	existing = read_questions(QUESTIONS_PATH)
	added = [row for path in batch_paths for row in read_questions(path)]
	rows = existing + added
	errors = find_errors(rows)
	if not errors:
		errors = [
			f"near duplicate: {rows[later]['question']} / {rows[earlier]['question']}"
			for earlier, later in find_near_duplicates(rows)
			if later >= len(existing)
		]
	if errors:
		sys.exit("\n".join(errors))
	write_questions(QUESTIONS_PATH, rows)
	print(f"Added {len(added)} questions, {len(rows)} in total")


if __name__ == "__main__":
	main(sys.argv[1:])
