"""Loads the third-party dataset and matches its questions to the PDF's by content (never by number)."""

from __future__ import annotations

import json
import re
import unicodedata
from dataclasses import dataclass
from pathlib import Path

# Cyrillic letters that look like Latin ones (the dataset has at least one "fuеr" with a Cyrillic е)
_HOMOGLYPHS = str.maketrans({"а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "х": "x", "у": "y"})


def words(text: str) -> tuple[str, ...]:
    """Word sequence ignoring case, punctuation, whitespace and look-alike Cyrillic letters."""
    text = unicodedata.normalize("NFKC", text).translate(_HOMOGLYPHS).lower()
    text = text.replace("ß", "ss")
    return tuple(re.findall(r"[0-9a-zäöü]+", text))


def text_key(text: str) -> tuple[str, ...]:
    """Order-insensitive word key, so swapped gender pairs ("Bürger/Bürgerin") still match."""
    return tuple(sorted(words(text)))


@dataclass
class DatasetQuestion:
    num: str
    prompt: str
    options: dict[str, str]  # letter -> text, in the dataset's own order
    solution: str
    category: str

    @property
    def group(self) -> str | None:
        return self.num.split("-")[0] if "-" in self.num else None

    @property
    def correct_text(self) -> str:
        return self.options[self.solution]


def load(path: Path) -> list[DatasetQuestion]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    questions = []
    for item in raw:
        questions.append(
            DatasetQuestion(
                num=item["num"],
                prompt=item["question"],
                options={letter: item[letter] for letter in "abcd"},
                solution=item["solution"],
                category=item["category"].strip().strip("'\"").strip(),
            )
        )
    return questions
