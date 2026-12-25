"""Parses the official BAMF catalogue PDF into raw questions (text, option order, image regions)."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

import fitz  # PyMuPDF

CHECKBOXES = ("\uf0a3", "\u25a1")  # older and newer questions use different checkbox glyphs
HEADER_BOTTOM = 130  # page header (BAMF logo) sits above this y
FOOTER_TOP = 760  # "Seite x von y" sits below this y

STATE_CODES = {
    "Baden-Württemberg": "BW",
    "Bayern": "BY",
    "Berlin": "BE",
    "Brandenburg": "BB",
    "Bremen": "HB",
    "Hamburg": "HH",
    "Hessen": "HE",
    "Mecklenburg-Vorpommern": "MV",
    "Niedersachsen": "NI",
    "Nordrhein-Westfalen": "NW",
    "Rheinland-Pfalz": "RP",
    "Saarland": "SL",
    "Sachsen": "SN",
    "Sachsen-Anhalt": "ST",
    "Schleswig-Holstein": "SH",
    "Thüringen": "TH",
}

_STATE_HEADING = re.compile(r"^Fragen für das Bundesland (.+)$")
_TASK_HEADING = re.compile(r"^Aufgabe (\d+)$")
_PICTURE_LABEL = re.compile(r"^Bild [1-4]$")
_CREDIT = re.compile(r"^(©|In Anlehnung an)")


@dataclass
class Region:
    """A rectangular area of a PDF page, used to render images."""

    page: int
    bbox: tuple[float, float, float, float]


@dataclass
class RawQuestion:
    number: str  # BAMF question number: "1".."300" or "<state>-<1..10>"
    state: str | None
    prompt: str
    options: list[str]
    images: list[Region] = field(default_factory=list)
    credits: list[str] = field(default_factory=list)

    @property
    def has_picture_options(self) -> bool:
        return [o for o in self.options] == ["Bild 1", "Bild 2", "Bild 3", "Bild 4"]


def _join_lines(lines: list[str]) -> str:
    text = " ".join(line.strip() for line in lines if line.strip())
    return re.sub(r"\s+", " ", text).strip()


def _elements(doc: fitz.Document):
    """Yield ('text', page, bbox, lines) and ('image', page, bbox, None) in visual reading order.

    Text is regrouped into visual rows (same baseline), because the PDF's block order does not
    always follow the layout: a checkbox glyph and its option text can live in separate blocks.
    """
    for page_index in range(doc.page_count):
        page = doc[page_index]
        spans = []
        for block in page.get_text("dict")["blocks"]:
            for line in block.get("lines", []):
                text = "".join(span["text"] for span in line["spans"]).strip()
                x0, y0, x1, y1 = line["bbox"]
                if not text or y1 <= HEADER_BOTTOM or y0 >= FOOTER_TOP:
                    continue
                spans.append((y0, x0, y1, x1, text))
        spans.sort(key=lambda span: ((span[0] + span[2]) / 2, span[1]))
        rows: list[list] = []
        for y0, x0, y1, x1, text in spans:
            # same visual row when vertical centres are close (glyph and text boxes differ in height)
            if rows and abs((rows[-1][0] + rows[-1][2]) / 2 - (y0 + y1) / 2) < 6:
                rows[-1][1].append((x0, text))
                rows[-1][2] = max(rows[-1][2], y1)
            else:
                rows.append([y0, [(x0, text)], y1])
        items = []
        for y0, parts, y1 in rows:
            parts.sort()
            x0 = parts[0][0]
            items.append((y0, x0, "text", (x0, y0, 0, y1), [t for _, t in parts]))
        for info in page.get_image_info():
            x0, y0, x1, y1 = info["bbox"]
            if y1 <= HEADER_BOTTOM:
                continue
            items.append((y0, x0, "image", (x0, y0, x1, y1), None))
        items.sort(key=lambda item: (item[0], item[1]))
        for _, _, kind, bbox, lines in items:
            yield kind, page_index, bbox, lines


def parse(pdf_path: Path) -> list[RawQuestion]:
    doc = fitz.open(pdf_path)
    questions: list[RawQuestion] = []
    state: str | None = None
    current: RawQuestion | None = None
    prompt_lines: list[str] = []

    def finish():
        nonlocal current
        if current is not None:
            if not current.prompt:
                current.prompt = _join_lines(prompt_lines)
            questions.append(current)
        current = None

    for kind, page, bbox, lines in _elements(doc):
        if kind == "image":
            if current is None:
                raise ValueError(f"image on page {page + 1} outside any question")
            if current.options:
                raise ValueError(f"image after options in question {current.number}")
            current.images.append(Region(page, bbox))
            continue

        for line in lines:
            if line.startswith("Teil ") or line == "Allgemeine Fragen":
                continue
            state_match = _STATE_HEADING.match(line)
            if state_match:
                finish()
                name = state_match.group(1).strip()
                if name not in STATE_CODES:
                    raise ValueError(f"unknown state heading {name!r}")
                state = STATE_CODES[name]
                continue
            task_match = _TASK_HEADING.match(line)
            if task_match:
                finish()
                number = task_match.group(1)
                if state is not None:
                    number = f"{state}-{number}"
                current = RawQuestion(number=number, state=state, prompt="", options=[])
                prompt_lines = []
                continue
            if current is None:
                continue  # title page, notes
            if line[0] in CHECKBOXES:
                if not current.prompt:
                    current.prompt = _join_lines(prompt_lines)
                current.options.append(line[1:].strip())
                continue
            if current.options and not current.options[-1]:
                current.options[-1] = line  # text of an option whose checkbox was a separate span
                continue
            if current.options:
                current.options[-1] = _join_lines([current.options[-1], line])
                continue
            if _PICTURE_LABEL.match(line):
                continue  # "Bild 1 … Bild 4" captions under picture options
            if _CREDIT.match(line):
                current.credits.append(line)
                continue
            if not prompt_lines and line == f"{current.number.split('-')[-1]}.":
                continue  # some newer questions repeat their number ("184.") above the prompt
            prompt_lines.append(line)

    finish()
    return questions
