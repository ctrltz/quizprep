# Leben in Deutschland prep

A personal practice site for the German "Leben in Deutschland" test: browse the official questions, practise them, and sit mock exams.

## Language

### Catalogue

**Catalogue**:
The full official set of 460 test questions published by BAMF: 300 general questions plus 10 state questions for each of the 16 states.
_Avoid_: Question bank, Fragenkatalog (in code and docs)

**Question**:
One catalogue item: a prompt, four options, and exactly one correct option, identified by its question number.
_Avoid_: Item, card, task

**Option**:
One of the four possible answers to a question, labelled a–d.
_Avoid_: Answer (ambiguous with the user's chosen option), choice

**Explanation**:
Free text attached to one question that explains its correct option; written by hand, in any language, and only some questions have one.
_Avoid_: Context, note, hint, comment

**Term**:
A word or phrase in a question's prompt or options that a non-native speaker may not understand, with one definition shared by every question that uses it; each question names its own terms explicitly, in the form they take in that question.
_Avoid_: Vocabulary, word, gloss, Begriff

**Question number**:
A question's identifier exactly as numbered in the official BAMF catalogue: `1`–`300` for general questions, `<state code>-<1–10>` (e.g. `SN-3`) for state questions.
_Avoid_: ID, index

**General question**:
One of the 300 questions every candidate must know, regardless of state.
_Avoid_: Federal question, common question

**State question**:
One of the 10 questions specific to a single Bundesland.
_Avoid_: Landesfrage, regional question

**Home state**:
The Bundesland whose state questions the user studies; defaults to Saxony (SN).
_Avoid_: Region, selected state, Land

**Study set**:
The 310 questions relevant to the user: all general questions plus the home state's state questions.
_Avoid_: My questions, pool

### Studying

**Browse**:
An overview of every question in the study set, each one reachable directly by its question number and showing whether it is starred.
_Avoid_: Catalogue view, list mode, search

**Practice**:
Answering not-yet-learned questions from the study set one at a time, with immediate feedback after each; can be limited to starred questions.
_Avoid_: Quiz, training, drill

**Mock exam**:
A timed simulation of the real test: 33 questions (30 general, 3 state) drawn at random from the whole study set, answered within 60 minutes and scored only at the end.
_Avoid_: Test, simulation, Probetest

**Pass mark**:
17 correct out of 33 in a mock exam, the threshold required for naturalisation.
_Avoid_: Threshold, passing score

**Learned question**:
A question the user has answered correctly at least 3 times plus once more for every wrong answer; learned questions no longer appear in practice.
_Avoid_: Mastered, done, completed

**Starred question**:
A question the user has marked as a problem; any question can be starred or unstarred at any time.
_Avoid_: Weak spot, bookmark, favourite, flagged

**Note**:
A hand-made study page on one topic that many questions share (e.g. "Regierung"), reached from "Notizen" and not tied to any single question.
_Avoid_: Cheat sheet, summary, article
