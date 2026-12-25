"""Builds the catalogue JSON and images (see docs/adr/0001).

Content (numbers, prompts, option order, images, credits) comes from the BAMF PDF.
Only each question's correct option, and its topic category, come from the dataset,
matched by content. Questions whose wording differs from the dataset use the
hand-checked OVERRIDES table below.

Usage (from the catalogue/ directory):  uv run python -m lid_catalogue.build
"""

from __future__ import annotations

import argparse
import io
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

import fitz
from PIL import Image

from . import dataset as ds
from . import pdf, sources

REPO_ROOT = Path(__file__).resolve().parents[2]
CATALOGUE_FILE = Path("src/data/catalogue.json")
IMAGE_DIR = Path("public/images")

LETTERS = "abcd"

CATEGORIES_DE = {
    "History & Geography": "Geschichte & Geografie",
    "Law & Governance": "Recht & Staat",
    "Elections": "Wahlen",
    "Education & Religion": "Bildung & Religion",
    "Economy & Employment": "Wirtschaft & Arbeit",
    "Rights & Freedoms": "Grundrechte",
    "Democracy & Politics": "Demokratie & Politik",
    "Federal System": "Föderalismus",
    "Constitution": "Verfassung",
    "Assembly & Protests": "Versammlung & Protest",
}

# Questions whose PDF wording differs from the dataset's, so they can't be matched by content.
# The correct option text was checked by hand against the PDF; the build finds its letter in the
# current PDF order and fails if that text is gone (e.g. a new edition rewords the question).
OVERRIDES: dict[str, tuple[str, str]] = {
    # number: (correct option text, dataset category)
    "5": (
        "Die Wählerin/der Wähler darf bei der Wahl weder beeinflusst noch zu einer bestimmten "
        "Stimmabgabe gezwungen werden und keine Nachteile durch die Wahl haben.",
        "Democracy & Politics",
    ),
    "14": ("meine Meinung im Internet äußern kann.", "Rights & Freedoms"),
    "108": ("Bürgerin/Bürger der Bundesrepublik Deutschland ist und mindestens 18 Jahre alt ist.", "Elections"),
    "199": ("das Ministerium für Staatssicherheit.", "History & Geography"),
    "220": (
        "an die Opfer des Nationalsozialismus (Tag der Befreiung des Vernichtungslagers Auschwitz)",
        "History & Geography",
    ),
    "249": ("die Eltern", "Rights & Freedoms"),
    "279": ("Regeln, an die sich alle Bewohnerinnen und Bewohner halten müssen.", "Law & Governance"),
    "BE-9": ("Regierende Bürgermeisterin/Regierender Bürgermeister", "Law & Governance"),
    "HB-9": ("Präsidentin/Präsident des Senates", "Law & Governance"),
    "MV-9": ("Ministerpräsidentin/Ministerpräsident", "Law & Governance"),
    "MV-10": ("Außenministerin/Außenminister", "Law & Governance"),
}

PROMPT_IMAGE_WIDTH = 900
OPTION_IMAGE_WIDTH = 360
RENDER_DPI = 220


class BuildError(Exception):
    pass


def _render(doc: fitz.Document, region: pdf.Region, max_width: int, out_path: Path) -> None:
    pixmap = doc[region.page].get_pixmap(clip=fitz.Rect(region.bbox), dpi=RENDER_DPI)
    image = Image.open(io.BytesIO(pixmap.tobytes("png"))).convert("RGB")
    if image.width > max_width:
        image = image.resize((max_width, round(image.height * max_width / image.width)), Image.LANCZOS)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    image.save(out_path, "WEBP", quality=82, method=6)


def _match_answers(raw: list[pdf.RawQuestion], data: list[ds.DatasetQuestion]) -> dict[str, tuple[str, str]]:
    """Return number -> (correct letter in PDF order, dataset category)."""
    index: dict[tuple, list[ds.DatasetQuestion]] = defaultdict(list)
    for item in data:
        index[(item.group, ds.text_key(item.prompt), frozenset(ds.text_key(o) for o in item.options.values()))].append(item)

    answers: dict[str, tuple[str, str]] = {}
    errors: list[str] = []
    for question in raw:
        key = (question.state, ds.text_key(question.prompt), frozenset(ds.text_key(o) for o in question.options))
        matches = index.get(key, [])
        if question.number in OVERRIDES:
            if matches:
                errors.append(f"{question.number}: override is stale, the dataset now matches by content")
            correct_text, category = OVERRIDES[question.number]
            if question.options.count(correct_text) != 1:
                errors.append(f"{question.number}: overridden answer {correct_text!r} is not an option in the PDF")
                continue
            answers[question.number] = (LETTERS[question.options.index(correct_text)], category)
            continue
        if len(matches) != 1:
            errors.append(f"{question.number}: {len(matches)} dataset matches for {question.prompt!r}")
            continue
        match = matches[0]
        # prefer exact word order (options like "1=…, 2=…" differ only in order), then order-insensitive
        letters = [LETTERS[i] for i, o in enumerate(question.options) if ds.words(o) == ds.words(match.correct_text)]
        if not letters:
            correct_key = ds.text_key(match.correct_text)
            letters = [LETTERS[i] for i, o in enumerate(question.options) if ds.text_key(o) == correct_key]
        if len(letters) != 1:
            errors.append(f"{question.number}: correct option {match.correct_text!r} not found exactly once")
            continue
        answers[question.number] = (letters[0], match.category)
    if errors:
        raise BuildError("answer matching failed:\n  " + "\n  ".join(errors))
    return answers


def _validate(questions: list[dict], out_root: Path) -> None:
    errors = []
    general = [q for q in questions if q["kind"] == "general"]
    states = Counter(q["state"] for q in questions if q["kind"] == "state")
    if len(questions) != 460:
        errors.append(f"expected 460 questions, got {len(questions)}")
    if [q["number"] for q in general] != [str(n) for n in range(1, 301)]:
        errors.append("general questions are not numbered 1..300")
    if len(states) != 16 or any(count != 10 for count in states.values()):
        errors.append(f"expected 10 questions for each of 16 states, got {dict(states)}")
    for q in questions:
        if len(q["options"]) != 4:
            errors.append(f"{q['number']}: {len(q['options'])} options")
        if q["correct"] not in LETTERS:
            errors.append(f"{q['number']}: invalid correct option {q['correct']!r}")
        images = [o["image"] for o in q["options"] if "image" in o]
        if "image" in q:
            images.append(q["image"]["src"])
        for src in images:
            if not (out_root / "public" / src).is_file():
                errors.append(f"{q['number']}: missing image {src}")
    if errors:
        raise BuildError("validation failed:\n  " + "\n  ".join(errors))


def build(pdf_path: Path, dataset_path: Path, out_root: Path) -> dict:
    """Build the catalogue into out_root (src/data/catalogue.json and public/images/) and return it."""
    raw = pdf.parse(pdf_path)
    answers = _match_answers(raw, ds.load(dataset_path))
    doc = fitz.open(pdf_path)
    image_dir = out_root / IMAGE_DIR

    questions = []
    for question in raw:
        correct, category = answers[question.number]
        if category not in CATEGORIES_DE:
            raise BuildError(f"{question.number}: unknown category {category!r}")
        entry: dict = {"number": question.number, "kind": "state" if question.state else "general"}
        if question.state:
            entry["state"] = question.state
        entry["prompt"] = question.prompt
        if question.has_picture_options:
            if len(question.images) != 4:
                raise BuildError(f"{question.number}: picture options need 4 images, found {len(question.images)}")
            pictures = sorted(question.images, key=lambda region: region.bbox[0])  # left to right = Bild 1..4
            entry["options"] = []
            for letter, label, region in zip(LETTERS, question.options, pictures):
                name = f"{question.number}-{letter}.webp"
                _render(doc, region, OPTION_IMAGE_WIDTH, image_dir / name)
                entry["options"].append({"text": label, "image": f"images/{name}"})
        else:
            if len(question.images) > 1:
                raise BuildError(f"{question.number}: {len(question.images)} prompt images")
            entry["options"] = [{"text": text} for text in question.options]
            if question.images:
                name = f"{question.number}.webp"
                _render(doc, question.images[0], PROMPT_IMAGE_WIDTH, image_dir / name)
                entry["image"] = {"src": f"images/{name}"}
                if question.credits:
                    entry["image"]["credit"] = " · ".join(question.credits)
        entry["correct"] = correct
        entry["category"] = CATEGORIES_DE[category]
        questions.append(entry)

    _validate(questions, out_root)
    catalogue = {
        "source": {
            "catalogue": sources.BAMF_PDF.description,
            "catalogueSha256": sources.BAMF_PDF.sha256,
            "answers": sources.DATASET.description,
        },
        "questions": questions,
    }
    out_file = out_root / CATALOGUE_FILE
    out_file.parent.mkdir(parents=True, exist_ok=True)
    out_file.write_text(json.dumps(catalogue, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return catalogue


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out-root", type=Path, default=REPO_ROOT, help="site root to write into")
    args = parser.parse_args(argv)
    try:
        catalogue = build(sources.fetch(sources.BAMF_PDF), sources.fetch(sources.DATASET), args.out_root)
    except BuildError as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    print(f"wrote {len(catalogue['questions'])} questions to {args.out_root / CATALOGUE_FILE}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
