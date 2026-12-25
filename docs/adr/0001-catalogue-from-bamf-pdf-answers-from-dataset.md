# Catalogue content comes from the BAMF PDF; only correct options come from a third-party dataset

BAMF publishes the catalogue only as a PDF (Stand 07.05.2025) without marking the correct options. The best open dataset ([leben-in-deutschland/leben-in-deutschland-app](https://github.com/leben-in-deutschland/leben-in-deutschland-app), `src/web/data/question.json`) has correct options for all 460 questions, but it has drawbacks. It uses its own question numbering: only 4 of the 300 general questions share their PDF number, and 7 states have state questions 8–10 shifted. It also reorders options in 43 questions and has different wording in 11. So a one-off Python script takes question numbers, prompts, option order and images from the PDF, and takes only the correct option from the dataset. It finds each question's correct option by matching option text, not by letter. The 11 questions whose wording differs are checked by hand. The result is committed to the repo as a single JSON snapshot. That way question numbers and wording match what the official PDF and the real test use.

## Considered Options

- **Use the dataset as-is.** Least work, but question numbers wouldn't match BAMF's, and about 1 in 8 questions would differ from the official text.
- **Renumber the dataset with a mapping table.** Fixes the numbering but keeps the dataset's wording differences.

## Consequences

- The PDF, not the dataset, decides the question numbers. A question number in the app always means BAMF's numbering.
- When BAMF publishes a new catalogue, the script is re-run by hand. Progress on renumbered questions may attach to the wrong question, which is accepted for a personal tool.
