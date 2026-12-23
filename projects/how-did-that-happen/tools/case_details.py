"""Turn the coded columns of a NEISS row into short lines of plain English.

The codes come from the 2019 NEISS Coding Manual.
"""
import calendar

DATE, BODY_PART, DIAGNOSIS = 1, 7, 8
DISPOSITION, LOCATION, ALCOHOL = 13, 14, 19

BODY_PARTS = {
	"30": "shoulder", "31": "upper body", "32": "elbow", "33": "lower arm", "34": "wrist", "35": "knee",
	"36": "lower leg", "37": "ankle", "38": "pubic area", "75": "head", "76": "face", "77": "eye",
	"79": "lower body", "80": "upper arm", "81": "upper leg", "82": "hand", "83": "foot",
	"84": "a quarter to half of the body", "85": "most of the body", "88": "mouth", "89": "neck",
	"92": "finger", "93": "toe", "94": "ear",
}
DIAGNOSES = {
	"41": "swallowed object", "42": "object in the airway", "46": "electrical burn", "47": "burn",
	"48": "scald", "49": "chemical burn", "50": "amputation", "51": "burn from heat", "52": "concussion",
	"53": "bruise or scrape", "54": "crushing injury", "55": "dislocation", "56": "object stuck in the body",
	"57": "broken bone", "58": "deep bruise", "59": "cut", "60": "dental injury", "61": "nerve damage",
	"62": "internal injury", "63": "puncture wound", "64": "strain or sprain", "65": "lack of oxygen",
	"66": "bleeding", "67": "electric shock", "68": "poisoning", "69": "near drowning", "72": "torn skin or tissue",
	"73": "radiation burn", "74": "rash or eye irritation",
}
PLACES = {
	"1": "At home", "2": "On a farm or ranch", "4": "On a street or highway", "5": "In a public place",
	"6": "In a mobile home", "7": "At an industrial site", "8": "At a school",
	"9": "At a place for sports or recreation",
}
OUTCOMES = {
	"1": "Treated or checked, then sent home", "2": "Moved to another hospital", "4": "Admitted to the hospital",
	"5": "Kept for observation", "6": "Left before being seen, or against medical advice",
}


def describe(row):
	month, _, year = row[DATE].split("/")
	details = [f"When: {calendar.month_name[int(month)]} {year}"]
	if row[LOCATION] in PLACES:
		details.append(f"Where: {PLACES[row[LOCATION]]}")
	injury = DIAGNOSES.get(row[DIAGNOSIS])
	if injury:
		part = BODY_PARTS.get(row[BODY_PART])
		details.append(f"Injury: {injury[0].upper()}{injury[1:]}" + (f", {part}" if part else ""))
	if row[DISPOSITION] in OUTCOMES:
		details.append(f"What happened next: {OUTCOMES[row[DISPOSITION]]}")
	if row[ALCOHOL] == "1":
		details.append("Alcohol was involved")
	return details
