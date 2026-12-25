"""Pinned inputs for the catalogue build, downloaded on demand and checksum-verified."""

from __future__ import annotations

import hashlib
import time
import urllib.request
from dataclasses import dataclass
from pathlib import Path

CACHE_DIR = Path(__file__).resolve().parent.parent / "sources"


@dataclass(frozen=True)
class Source:
    filename: str
    url: str
    sha256: str
    description: str


BAMF_PDF = Source(
    filename="gesamtfragenkatalog-lebenindeutschland.pdf",
    url=(
        "https://www.bamf.de/SharedDocs/Anlagen/DE/Integration/Einbuergerung/"
        "gesamtfragenkatalog-lebenindeutschland.pdf?__blob=publicationFile&v=23"
    ),
    sha256="edd3ed5e56a35241b6cc61aa0630482dc9e64498db508a7d6892ccee2ec707a9",
    description="BAMF Gesamtfragenkatalog, Stand 07.05.2025",
)

DATASET_COMMIT = "a083dcd4f7b9adc493fc99dcf6c68a3ce956976d"

DATASET = Source(
    filename=f"question-{DATASET_COMMIT[:12]}.json",
    url=(
        "https://raw.githubusercontent.com/leben-in-deutschland/leben-in-deutschland-app/"
        f"{DATASET_COMMIT}/src/web/data/question.json"
    ),
    sha256="cd9e17d575ea76c31beb8fccbdc1589e2645471006c7aec12eeeb0e08e5ea5ce",
    description=f"leben-in-deutschland/leben-in-deutschland-app@{DATASET_COMMIT[:12]}",
)


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def fetch(source: Source, cache_dir: Path = CACHE_DIR) -> Path:
    """Return a local path to the source, downloading it if needed. Fails on checksum mismatch."""
    cache_dir.mkdir(parents=True, exist_ok=True)
    path = cache_dir / source.filename
    if not path.exists():
        request = urllib.request.Request(source.url, headers={"User-Agent": "lid-catalogue-build"})
        for attempt in range(3):  # bamf.de occasionally resets connections
            try:
                with urllib.request.urlopen(request, timeout=60) as response:
                    data = response.read()
                break
            except OSError:
                if attempt == 2:
                    raise
                time.sleep(2 * (attempt + 1))
        tmp = path.with_suffix(path.suffix + ".part")
        tmp.write_bytes(data)
        tmp.rename(path)
    actual = _sha256(path)
    if actual != source.sha256:
        raise RuntimeError(
            f"{source.description}: checksum mismatch for {path} "
            f"(expected {source.sha256}, got {actual}). Delete the file to re-download, "
            "or update the pin deliberately if the source changed."
        )
    return path
