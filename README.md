# Leben in Deutschland – Übung

A personal practice site for the German "Leben in Deutschland" test, hosted on GitHub Pages. You can browse the official questions, practise them until they're learned, star the hard ones and sit timed mock exams. Progress is stored only in the browser. The site works offline and can be installed to the home screen.

The domain vocabulary is in [GLOSSARY.md](GLOSSARY.md). Where the catalogue comes from is explained in [docs/adr/0001](docs/adr/0001-catalogue-from-bamf-pdf-answers-from-dataset.md).

## Site

```sh
npm install
npm run dev        # local dev server
npm test           # study engine tests (Vitest)
npm run build      # type-check and build into dist/
```

Pushes to `main` deploy to GitHub Pages via `.github/workflows/deploy.yml`. In the repo settings, Pages must be set to use "GitHub Actions" as its source.

- `src/engine/` is the study engine. It holds every rule: study set, learned rule, practice order, stars, mock exams, overview and export/import/reset.
- `src/ui/` holds the screens, which are thin views over the engine.
- `src/data/catalogue.json` and `public/images/` are generated. Don't edit them by hand.
- `src/content/` holds hand-written explanations and terms (YAML). The format is described at the top of each file. `npm test` checks them against the catalogue.

## Catalogue build

The catalogue is built once, by hand, with Python ([uv](https://docs.astral.sh/uv/)):

```sh
cd catalogue
uv run python -m lid_catalogue.build   # downloads the pinned sources, writes the catalogue and images
uv run pytest                          # checks the built catalogue against the real sources
```

Question text, numbering, option order, images and credits come from the BAMF PDF. Only the correct options and topic categories come from the [leben-in-deutschland](https://github.com/leben-in-deutschland/leben-in-deutschland-app) dataset, matched by content. Both sources are pinned by checksum in `catalogue/lid_catalogue/sources.py`.

When BAMF publishes a new catalogue:
1. Update the pin.
2. Re-run the build.
3. Resolve any questions the build reports as unmatched by adding them to `OVERRIDES` in `build.py`, after checking each one by hand.
