import csv
import json
import sys
import time
import urllib.parse
import urllib.request

BASE = "https://opentdb.com"
BATCH_SIZE = 50
DELAY_SECONDS = 5.5


def get_json(path):
	time.sleep(DELAY_SECONDS)
	with urllib.request.urlopen(BASE + path, timeout=30) as response:
		return json.load(response)


def decode(value):
	return urllib.parse.unquote(value)


def main(out_path):
	token = get_json("/api_token.php?command=request")["token"]
	categories = get_json("/api_category.php")["trivia_categories"]
	rows = []
	for category in categories:
		count = get_json(f"/api_count.php?category={category['id']}")["category_question_count"]["total_question_count"]
		fetched = 0
		while fetched < count:
			amount = min(BATCH_SIZE, count - fetched)
			data = get_json(f"/api.php?amount={amount}&category={category['id']}&token={token}&encode=url3986")
			if data["response_code"] != 0:
				print(f"{category['name']}: stopped with code {data['response_code']} at {fetched}/{count}", flush=True)
				break
			for q in data["results"]:
				rows.append([
					decode(q["category"]),
					q["type"],
					q["difficulty"],
					decode(q["question"]),
					decode(q["correct_answer"]),
					" | ".join(decode(a) for a in q["incorrect_answers"]),
				])
			fetched += len(data["results"])
		print(f"{category['name']}: {fetched}/{count}", flush=True)
	with open(out_path, "w", newline="", encoding="utf-8-sig") as f:
		writer = csv.writer(f)
		writer.writerow(["Category", "Type", "Difficulty", "Question", "Correct Answer", "Incorrect Answers"])
		writer.writerows(rows)
	print(f"Wrote {len(rows)} questions", flush=True)


if __name__ == "__main__":
	main(sys.argv[1] if len(sys.argv) > 1 else "OpenTDB.csv")
