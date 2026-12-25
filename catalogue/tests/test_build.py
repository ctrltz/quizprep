"""Tests the catalogue build through its entry point, on the real pinned inputs."""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

import pytest

from lid_catalogue import build, sources


@pytest.fixture(scope="session")
def inputs() -> tuple[Path, Path]:
    return sources.fetch(sources.BAMF_PDF), sources.fetch(sources.DATASET)


@pytest.fixture(scope="session")
def built(inputs, tmp_path_factory) -> tuple[dict, Path]:
    out_root = tmp_path_factory.mktemp("site")
    build.build(*inputs, out_root)
    written = json.loads((out_root / "src/data/catalogue.json").read_text(encoding="utf-8"))
    return written, out_root


@pytest.fixture(scope="session")
def by_number(built) -> dict[str, dict]:
    return {q["number"]: q for q in built[0]["questions"]}


def texts(question: dict) -> list[str]:
    return [option["text"] for option in question["options"]]


def correct_text(question: dict) -> str:
    return question["options"]["abcd".index(question["correct"])]["text"]


def test_catalogue_has_official_shape(built):
    questions = built[0]["questions"]
    assert len(questions) == 460
    assert [q["number"] for q in questions if q["kind"] == "general"] == [str(n) for n in range(1, 301)]
    states = Counter(q["state"] for q in questions if q["kind"] == "state")
    assert len(states) == 16 and set(states.values()) == {10}
    assert all(len(q["options"]) == 4 and q["correct"] in "abcd" for q in questions)
    assert all(q["category"] for q in questions)


def test_records_its_sources(built):
    source = built[0]["source"]
    assert "07.05.2025" in source["catalogue"]
    assert sources.DATASET_COMMIT[:12] in source["answers"]


def test_question_text_and_option_order_follow_the_pdf(by_number):
    q = by_number["1"]
    assert q["prompt"] == "In Deutschland dürfen Menschen offen etwas gegen die Regierung sagen, weil …"
    assert texts(q) == [
        "hier Religionsfreiheit gilt.",
        "die Menschen Steuern zahlen.",
        "die Menschen das Wahlrecht haben.",
        "hier Meinungsfreiheit gilt.",
    ]
    assert q["correct"] == "d"
    # an option whose checkbox and text are separate spans in the PDF, and wraps onto a second line
    assert texts(by_number["14"])[3] == "meine Meinung nur dann äußern darf, solange ich der Regierung nicht widerspreche."
    # newer questions use a different checkbox glyph and repeat their number above the prompt
    assert by_number["184"]["prompt"] == "Auf welcher rechtlichen Grundlage wurde der Staat Israel gegründet?"
    assert correct_text(by_number["184"]) == "eine Resolution der Vereinten Nationen"


def test_options_differing_only_in_order_get_the_right_answer(by_number):
    assert correct_text(by_number["176"]) == "1=Großbritannien, 2=Sowjetunion, 3=USA, 4=Frankreich"


SAXONY = {
    "SN-1": ("Welches Wappen gehört zum Freistaat Sachsen?", "Bild 4"),
    "SN-2": ("Welches ist ein Landkreis in Sachsen?", "Vogtlandkreis"),
    "SN-3": ("Für wie viele Jahre wird der Landtag in Sachsen gewählt?", "5"),
    "SN-4": ("Ab welchem Alter darf man in Sachsen bei Kommunalwahlen wählen?", "18"),
    "SN-5": ("Welche Farben hat die Landesflagge von Sachsen?", "weiß-grün"),
    "SN-6": ("Wo können Sie sich in Sachsen über politische Themen informieren?", "bei der Landeszentrale für politische Bildung"),
    "SN-7": ("Die Landeshauptstadt von Sachsen heißt …", "Dresden."),
    "SN-8": ("Welches Bundesland ist Sachsen?", "4"),
    "SN-9": ("Wie nennt man die Regierungschefin/den Regierungschef in Sachsen?", "Ministerpräsidentin/Ministerpräsident"),
    "SN-10": ("Welche Ministerin/welchen Minister hat Sachsen nicht?", "Außenministerin/Außenminister"),
}


@pytest.mark.parametrize("number", SAXONY)
def test_saxony_questions(by_number, number):
    prompt, answer = SAXONY[number]
    q = by_number[number]
    assert (q["kind"], q["state"], q["prompt"], correct_text(q)) == ("state", "SN", prompt, answer)


HAND_CHECKED = {
    "5": "Die Wählerin/der Wähler darf bei der Wahl weder beeinflusst noch zu einer bestimmten Stimmabgabe gezwungen werden und keine Nachteile durch die Wahl haben.",
    "14": "meine Meinung im Internet äußern kann.",
    "108": "Bürgerin/Bürger der Bundesrepublik Deutschland ist und mindestens 18 Jahre alt ist.",
    "199": "das Ministerium für Staatssicherheit.",
    "220": "an die Opfer des Nationalsozialismus (Tag der Befreiung des Vernichtungslagers Auschwitz)",
    "249": "die Eltern",
    "279": "Regeln, an die sich alle Bewohnerinnen und Bewohner halten müssen.",
    "BE-9": "Regierende Bürgermeisterin/Regierender Bürgermeister",
    "HB-9": "Präsidentin/Präsident des Senates",
    "MV-9": "Ministerpräsidentin/Ministerpräsident",
    "MV-10": "Außenministerin/Außenminister",
}


@pytest.mark.parametrize("number", HAND_CHECKED)
def test_hand_checked_questions(by_number, number):
    assert correct_text(by_number[number]) == HAND_CHECKED[number]


PICTURE_OPTION_QUESTIONS = ["21", "209", "226"] + [
    f"{state}-1" for state in ("BW BY BE BB HB HH HE MV NI NW RP SL SN ST SH TH".split())
]


def test_picture_option_questions_have_four_images(built, by_number):
    _, out_root = built
    with_picture_options = {q["number"] for q in by_number.values() if any("image" in o for o in q["options"])}
    assert with_picture_options == set(PICTURE_OPTION_QUESTIONS)
    for number in PICTURE_OPTION_QUESTIONS:
        q = by_number[number]
        assert texts(q) == ["Bild 1", "Bild 2", "Bild 3", "Bild 4"]
        assert all((out_root / "public" / o["image"]).is_file() for o in q["options"])
    assert correct_text(by_number["21"]) == "Bild 1"  # Bundesadler
    assert correct_text(by_number["226"]) == "Bild 2"  # EU flag


def test_prompt_images_and_credits(built, by_number):
    _, out_root = built
    with_image = {q["number"] for q in by_number.values() if "image" in q}
    assert with_image == {"55", "70", "130", "176", "181", "187", "216", "235"} | {
        f"{state}-8" for state in "BW BY BE BB HB HH HE MV NI NW RP SL SN ST SH TH".split()
    }
    assert all((out_root / "public" / by_number[n]["image"]["src"]).is_file() for n in with_image)
    assert by_number["55"]["image"]["credit"] == "© Deutscher Bundestag/Achim Melde"
    assert by_number["130"]["image"]["credit"] == "In Anlehnung an Bundeswahlordnung (BWO), Anlage 26"
    assert "credit" not in by_number["SN-8"]["image"]


def test_unmatched_question_fails_the_build(inputs, tmp_path):
    pdf_path, dataset_path = inputs
    data = json.loads(dataset_path.read_text(encoding="utf-8"))
    dresden = next(item for item in data if item["question"] == "Die Landeshauptstadt von Sachsen heißt …")
    dresden["question"] = "Eine Frage, die es im Katalog nicht gibt?"
    broken = tmp_path / "broken.json"
    broken.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")

    with pytest.raises(build.BuildError, match="SN-7"):
        build.build(pdf_path, broken, tmp_path / "site")
    assert not (tmp_path / "site/src/data/catalogue.json").exists()


def test_override_whose_answer_is_no_longer_an_option_fails_the_build(inputs, tmp_path, monkeypatch):
    monkeypatch.setitem(build.OVERRIDES, "14", ("eine Antwort, die es nicht gibt", "Rights & Freedoms"))
    with pytest.raises(build.BuildError, match="14: overridden answer"):
        build.build(*inputs, tmp_path / "site")
