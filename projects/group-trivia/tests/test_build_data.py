import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))

from build_data import find_errors, find_near_duplicates


def make_row(**changes):
	return {
		"category": "Music",
		"difficulty": "basic",
		"type": "multiple",
		"needs_choices": "no",
		"question": "Who sang Thriller?",
		"correct_answer": "Michael Jackson",
		"incorrect_answers": "Prince | Madonna | Cher",
		"source": "original",
		**changes,
	}


class FindErrorsTest(unittest.TestCase):
	def assert_error(self, text, *rows):
		self.assertIn(text, "\n".join(find_errors(rows)))

	def test_accepts_good_rows(self):
		boolean = make_row(type="boolean", question="Cher is a singer.", correct_answer="True", incorrect_answers="False")
		self.assertEqual(find_errors([make_row(), boolean]), [])

	def test_rejects_bad_rows(self):
		self.assert_error("duplicate question", make_row(), make_row(question="who sang  thriller?"))
		self.assert_error("missing question or answer", make_row(correct_answer=" "))
		self.assert_error("also a wrong answer", make_row(correct_answer="prince"))
		self.assert_error("repeated wrong answer", make_row(incorrect_answers="Cher | Cher | Prince"))
		self.assert_error("2 wrong answers", make_row(incorrect_answers="Cher | Prince"))
		self.assert_error("unknown category", make_row(category="Musik"))
		self.assert_error("unknown difficulty", make_row(difficulty="easy"))
		self.assert_error("must be True and False", make_row(type="boolean", correct_answer="Yes", incorrect_answers="No"))

	def test_finds_near_duplicates_with_the_same_answer(self):
		rows = [
			make_row(question="Who sang the song Thriller?"),
			make_row(question="Who sang the hit song Thriller?"),
			make_row(question="Who sang the song Purple Rain?", correct_answer="Prince"),
		]
		self.assertEqual(find_near_duplicates(rows), [(0, 1)])


if __name__ == "__main__":
	unittest.main()
