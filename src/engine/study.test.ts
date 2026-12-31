import { describe, expect, it } from "vitest";
import realCatalogue from "../data/catalogue.json";
import { loadProgress, saveProgress } from "./storage";
import { MOCK_EXAM_DURATION_MS, Study, emptyProgress } from "./study";
import type { Catalogue, Letter, Progress, Question, StateCode } from "./types";

// --- fixtures ---

function general(n: number): Question {
  return {
    number: String(n),
    kind: "general",
    prompt: `Allgemeine Frage ${n}?`,
    options: [{ text: "A" }, { text: "B" }, { text: "C" }, { text: "D" }],
    correct: "a",
    category: n % 2 === 0 ? "Wahlen" : "Grundrechte",
  };
}

function stateQuestion(state: StateCode, n: number): Question {
  return { ...general(n), number: `${state}-${n}`, kind: "state", state, prompt: `${state} Frage ${n}?`, category: "Föderalismus" };
}

const fixture: Catalogue = {
  source: { catalogue: "test", catalogueSha256: "", answers: "test" },
  questions: [
    ...Array.from({ length: 40 }, (_, i) => general(i + 1)),
    ...Array.from({ length: 10 }, (_, i) => stateQuestion("SN", i + 1)),
    ...Array.from({ length: 10 }, (_, i) => stateQuestion("BY", i + 1)),
  ],
};

/** Deterministic random source (mulberry32). */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function setup({ progress = emptyProgress(), seed = 1, catalogue = fixture } = {}) {
  const clock = { now: 1_700_000_000_000 };
  const study = new Study(catalogue, progress, { random: seeded(seed), now: () => clock.now });
  return { study, clock };
}

const RIGHT: Letter = "a";
const WRONG: Letter = "b";

function answerTimes(study: Study, number: string, letter: Letter, times: number) {
  for (let i = 0; i < times; i++) study.answer(number, letter);
}

// --- tests ---

describe("study set and home state", () => {
  it("defaults to Saxony: all general questions plus Saxony's state questions", () => {
    const { study } = setup();
    expect(study.homeState).toBe("SN");
    const set = study.studySet();
    expect(set).toHaveLength(50);
    expect(set.filter((q) => q.kind === "state").every((q) => q.state === "SN")).toBe(true);
  });

  it("changing home state swaps state questions and keeps progress for both", () => {
    const { study } = setup();
    study.answer("SN-1", RIGHT);
    study.setHomeState("BY");
    expect(study.studySet().some((q) => q.number === "SN-1")).toBe(false);
    expect(study.studySet().some((q) => q.number === "BY-1")).toBe(true);
    study.answer("BY-1", WRONG);
    study.setHomeState("SN");
    expect(study.grid().find((g) => g.number === "SN-1")?.status).toBe("right");
    expect(study.progress.records["BY-1"]).toEqual({ correct: 0, wrong: 1, last: "wrong" });
  });
});

describe("learned rule", () => {
  it("needs 3 correct answers when never answered wrongly", () => {
    const { study } = setup();
    answerTimes(study, "1", RIGHT, 2);
    expect(study.learnedStatus("1")).toEqual({ correct: 2, required: 3, learned: false });
    study.answer("1", RIGHT);
    expect(study.isLearned("1")).toBe(true);
  });

  it("needs one more correct answer per wrong answer, counted as a running total", () => {
    const { study } = setup();
    for (const letter of [RIGHT, RIGHT, WRONG, RIGHT] as Letter[]) study.answer("1", letter);
    expect(study.learnedStatus("1")).toEqual({ correct: 3, required: 4, learned: false });
    study.answer("1", RIGHT);
    expect(study.learnedStatus("1")).toEqual({ correct: 4, required: 4, learned: true });
  });

  it("does not record answers given with record: false", () => {
    const { study } = setup();
    expect(study.answer("1", WRONG, { record: false })).toBe(false);
    expect(study.isSeen("1")).toBe(false);
  });

  it("counts mock exam answers too", () => {
    const { study } = setup();
    const exam = study.startMockExam();
    const number = exam.questions[0];
    answerTimes(study, number, RIGHT, 2);
    study.answerMockExam(number, RIGHT);
    study.submitMockExam();
    expect(study.isLearned(number)).toBe(true);
  });
});

describe("practice order", () => {
  it("prefers unseen questions, repeating a seen one about 1 in 5 times", () => {
    const { study } = setup({ seed: 42 });
    for (let n = 1; n <= 10; n++) study.answer(String(n), WRONG); // 10 seen, 40 unseen
    let repeats = 0;
    const draws = 2000;
    for (let i = 0; i < draws; i++) {
      const pick = study.nextPracticeQuestion();
      if (pick.type !== "question") throw new Error("expected a question");
      if (study.isSeen(pick.number)) repeats++;
    }
    expect(repeats / draws).toBeGreaterThan(0.15);
    expect(repeats / draws).toBeLessThan(0.25);
  });

  it("draws from seen questions once nothing is unseen", () => {
    const { study } = setup();
    for (const q of study.studySet()) study.answer(q.number, WRONG);
    const pick = study.nextPracticeQuestion();
    expect(pick.type).toBe("question");
  });

  it("leaves out learned questions", () => {
    const { study } = setup();
    const set = study.studySet();
    for (const q of set.slice(1)) answerTimes(study, q.number, RIGHT, 3);
    for (let i = 0; i < 20; i++) {
      expect(study.nextPracticeQuestion()).toEqual({ type: "question", number: set[0].number });
    }
  });

  it("avoids repeating the previous question when another candidate exists", () => {
    const { study } = setup();
    for (let i = 0; i < 50; i++) {
      const pick = study.nextPracticeQuestion({ previous: "1", kind: "general" });
      expect(pick).not.toEqual({ type: "question", number: "1" });
    }
  });

  it("filters by kind and category", () => {
    const { study } = setup();
    for (let i = 0; i < 50; i++) {
      const state = study.nextPracticeQuestion({ kind: "state" });
      expect(state.type === "question" && study.question(state.number).state).toBe("SN");
      const wahlen = study.nextPracticeQuestion({ category: "Wahlen" });
      expect(wahlen.type === "question" && study.question(wahlen.number).category).toBe("Wahlen");
    }
    expect(study.categories()).toEqual(["Föderalismus", "Grundrechte", "Wahlen"]);
  });

  it("can go through questions in number order, skipping learned ones", () => {
    const { study } = setup();
    answerTimes(study, "2", RIGHT, 3);
    expect(study.nextPracticeQuestion({ order: "number" })).toEqual({ type: "question", number: "1" });
    expect(study.nextPracticeQuestion({ order: "number", previous: "1" })).toEqual({ type: "question", number: "3" });
    expect(study.nextPracticeQuestion({ order: "number", previous: "SN-10" })).toEqual({ type: "question", number: "1" });
  });

  it("reports everything learned, and can keep practising learned questions", () => {
    const { study } = setup();
    for (const q of study.studySet()) answerTimes(study, q.number, RIGHT, 3);
    expect(study.nextPracticeQuestion()).toEqual({ type: "allLearned" });
    expect(study.nextPracticeQuestion({ includeLearned: true }).type).toBe("question");
  });

  it("reports an empty pool when a filter matches nothing", () => {
    const { study } = setup();
    expect(study.nextPracticeQuestion({ starredOnly: true })).toEqual({ type: "empty" });
  });
});

describe("stars", () => {
  it("starred practice only offers starred questions, learned ones included", () => {
    const { study } = setup();
    study.star("5");
    study.star("SN-2");
    answerTimes(study, "5", RIGHT, 3);
    const picks = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const pick = study.nextPracticeQuestion({ starredOnly: true });
      if (pick.type === "question") picks.add(pick.number);
    }
    expect(picks).toEqual(new Set(["5", "SN-2"]));
  });

  it("stars change only through star and unstar", () => {
    const { study } = setup();
    study.answer("1", WRONG);
    expect(study.isStarred("1")).toBe(false);
    study.star("1");
    answerTimes(study, "1", RIGHT, 5);
    expect(study.isStarred("1")).toBe(true);
    study.unstar("1");
    expect(study.isStarred("1")).toBe(false);
  });
});

describe("mock exam", () => {
  it("draws 30 general and 3 home-state questions from the whole study set, learned ones included", () => {
    const { study } = setup();
    for (const q of study.studySet()) answerTimes(study, q.number, RIGHT, 3);
    const exam = study.startMockExam();
    expect(exam.questions).toHaveLength(33);
    expect(new Set(exam.questions).size).toBe(33);
    const questions = exam.questions.map((n) => study.question(n));
    expect(questions.filter((q) => q.kind === "general")).toHaveLength(30);
    expect(questions.filter((q) => q.kind === "state").map((q) => q.state)).toEqual(["SN", "SN", "SN"]);
    expect(exam.remainingMs).toBe(MOCK_EXAM_DURATION_MS);
  });

  it("lets answers change before submitting, gives no feedback, and scores against 17", () => {
    const { study } = setup();
    const { questions } = study.startMockExam();
    for (const n of questions) study.answerMockExam(n, WRONG);
    for (const n of questions.slice(0, 17)) study.answerMockExam(n, RIGHT);
    expect(study.isSeen(questions[0])).toBe(false); // nothing recorded until submit
    const result = study.submitMockExam();
    expect(result).toMatchObject({ score: 17, passed: true, timedOut: false });
    expect(study.mockExam()).toBeNull();
    expect(study.progress.records[questions[0]]).toEqual({ correct: 1, wrong: 0, last: "right" });
    expect(study.progress.records[questions[32]]).toEqual({ correct: 0, wrong: 1, last: "wrong" });
  });

  it("fails with 16 correct", () => {
    const { study } = setup();
    const { questions } = study.startMockExam();
    for (const n of questions.slice(0, 16)) study.answerMockExam(n, RIGHT);
    expect(study.submitMockExam()).toMatchObject({ score: 16, passed: false });
  });

  it("scores unanswered questions as wrong without recording them", () => {
    const { study } = setup();
    const { questions } = study.startMockExam();
    study.answerMockExam(questions[0], RIGHT);
    const result = study.submitMockExam();
    expect(result.score).toBe(1);
    expect(study.isSeen(questions[1])).toBe(false);
  });

  it("submits itself when the 60 minutes run out", () => {
    const { study, clock } = setup();
    const { questions, startedAt } = study.startMockExam();
    study.answerMockExam(questions[0], RIGHT);
    clock.now += MOCK_EXAM_DURATION_MS - 1;
    expect(study.mockExam()?.remainingMs).toBe(1);
    clock.now += 1;
    expect(study.mockExam()).toBeNull();
    expect(study.answerMockExam(questions[1], RIGHT)).toBe(false);
    const [result] = study.mockExamResults();
    expect(result).toMatchObject({ score: 1, timedOut: true, finishedAt: startedAt + MOCK_EXAM_DURATION_MS });
    expect(study.isSeen(questions[0])).toBe(true);
  });

  it("survives a reload with the timer still running, and times out while away", () => {
    const first = setup();
    const { questions } = first.study.startMockExam();
    first.study.answerMockExam(questions[0], RIGHT);
    const saved = first.study.progress;

    const resumed = setup({ progress: saved });
    resumed.clock.now = first.clock.now + 10 * 60 * 1000;
    expect(resumed.study.mockExam()).toMatchObject({ answers: { [questions[0]]: RIGHT }, remainingMs: 50 * 60 * 1000 });

    const late = new Study(fixture, saved, { random: seeded(1), now: () => first.clock.now + MOCK_EXAM_DURATION_MS });
    expect(late.mockExam()).toBeNull();
    expect(late.mockExamResults()[0]).toMatchObject({ timedOut: true, score: 1 });
  });

  it("finishes an exam that ran out while away before showing progress anywhere", () => {
    const { study, clock } = setup();
    const { questions } = study.startMockExam();
    study.answerMockExam(questions[0], RIGHT);
    clock.now += MOCK_EXAM_DURATION_MS;
    expect(study.overview()).toMatchObject({ seen: 1, recentResults: [{ timedOut: true, score: 1 }] });
  });

  it("finishes an expired exam before recording a newer practice answer", () => {
    const { study, clock } = setup();
    const { questions } = study.startMockExam();
    study.answerMockExam(questions[0], WRONG);
    clock.now += MOCK_EXAM_DURATION_MS;
    study.answer(questions[0], RIGHT);
    expect(study.progress.records[questions[0]]).toEqual({ correct: 1, wrong: 1, last: "right" });
  });

  it("allows only one mock exam at a time and keeps past results newest first", () => {
    const { study, clock } = setup();
    study.startMockExam();
    expect(() => study.startMockExam()).toThrow();
    study.submitMockExam();
    clock.now += 1000;
    study.startMockExam();
    study.submitMockExam();
    const results = study.mockExamResults();
    expect(results).toHaveLength(2);
    expect(results[0].startedAt).toBeGreaterThan(results[1].startedAt);
  });
});

describe("browse grid and overview", () => {
  it("shows unseen, last answer right or wrong, and stars", () => {
    const { study } = setup();
    study.answer("1", RIGHT);
    study.answer("2", RIGHT);
    study.answer("2", WRONG);
    study.star("3");
    const grid = study.grid();
    expect(grid).toHaveLength(50);
    expect(grid.slice(0, 4)).toEqual([
      { number: "1", status: "right", starred: false },
      { number: "2", status: "wrong", starred: false },
      { number: "3", status: "unseen", starred: true },
      { number: "4", status: "unseen", starred: false },
    ]);
  });

  it("counts seen, learned and starred within the study set, with recent mock exams", () => {
    const { study } = setup();
    study.answer("1", WRONG);
    answerTimes(study, "2", RIGHT, 3);
    study.star("3");
    study.star("BY-1"); // other state: not in the study set
    study.startMockExam();
    study.submitMockExam();
    const overview = study.overview();
    expect(overview).toMatchObject({ total: 50, seen: 2, learned: 1, starred: 1 });
    expect(overview.recentResults).toHaveLength(1);
  });

  it("counts seen and learned per category within the study set", () => {
    const { study } = setup();
    study.answer("1", WRONG); // Grundrechte, seen
    answerTimes(study, "2", RIGHT, 3); // Wahlen, learned
    answerTimes(study, "SN-1", RIGHT, 3); // Föderalismus, learned
    study.answer("BY-1", RIGHT); // not in the study set
    expect(study.categoryStats()).toEqual([
      { category: "Föderalismus", total: 10, seen: 1, learned: 1 },
      { category: "Grundrechte", total: 20, seen: 1, learned: 0 },
      { category: "Wahlen", total: 20, seen: 1, learned: 1 },
    ]);
  });
});

describe("export, import and reset", () => {
  it("round-trips progress through export and import", () => {
    const { study } = setup();
    study.answer("1", RIGHT);
    study.star("2");
    study.setHomeState("BY");
    study.startMockExam();
    const exported = study.exportProgress();

    const other = setup().study;
    expect(other.importProgress(exported)).toEqual({ ok: true });
    expect(other.progress).toEqual(study.progress);
  });

  it.each([
    ["not JSON", "{oops"],
    ["wrong version", JSON.stringify({ ...emptyProgress(), version: 2 })],
    ["unknown state", JSON.stringify({ ...emptyProgress(), homeState: "XX" })],
    ["unknown question", JSON.stringify({ ...emptyProgress(), starred: ["999"] })],
    ["bad record", JSON.stringify({ ...emptyProgress(), records: { "1": { correct: -1, wrong: 0, last: "right" } } })],
    ["inherited key as state", JSON.stringify({ ...emptyProgress(), homeState: "constructor" })],
    ["empty running exam", JSON.stringify({ ...emptyProgress(), mockExam: { questions: [], answers: {}, startedAt: 0 } })],
    [
      "unrenderable result date",
      JSON.stringify({
        ...emptyProgress(),
        mockExamResults: [
          {
            questions: Array.from({ length: 33 }, (_, i) => String(i + 1)),
            answers: {},
            startedAt: 0,
            finishedAt: 1e300,
            score: 0,
            passed: false,
            timedOut: false,
          },
        ],
      }),
    ],
  ])("rejects an invalid file (%s) and leaves progress unchanged", (_, text) => {
    const { study } = setup();
    study.answer("1", RIGHT);
    const before = study.progress;
    const result = study.importProgress(text);
    expect(result.ok).toBe(false);
    expect(study.progress).toEqual(before);
  });

  it("reset clears answers and mock exams but keeps stars and home state", () => {
    const { study } = setup();
    study.answer("1", RIGHT);
    study.star("2");
    study.setHomeState("BY");
    study.startMockExam();
    study.submitMockExam();
    study.startMockExam();
    study.reset();
    expect(study.progress).toEqual({ ...emptyProgress(), homeState: "BY", starred: ["2"] } satisfies Progress);
  });

  it("notifies subscribers on every change", () => {
    const { study } = setup();
    let calls = 0;
    study.subscribe(() => calls++);
    study.answer("1", RIGHT);
    study.star("1");
    study.answer("1", RIGHT, { record: false });
    expect(calls).toBe(2);
  });
});

describe("storage", () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };

  it("saves and loads progress", () => {
    const storage = memory();
    const { study } = setup();
    study.star("1");
    expect(saveProgress(storage, study.progress)).toBe(true);
    expect(loadProgress(storage, fixture)).toEqual(study.progress);
  });

  it("starts fresh when storage is missing, blocked or corrupt", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadProgress(null, fixture)).toEqual(emptyProgress());
    expect(loadProgress(blocked, fixture)).toEqual(emptyProgress());
    expect(saveProgress(blocked, emptyProgress())).toBe(false);
    const corrupt = memory();
    corrupt.setItem("quizprep.progress", "{nope");
    expect(loadProgress(corrupt, fixture)).toEqual(emptyProgress());
  });
});

describe("real catalogue", () => {
  const catalogue = realCatalogue as Catalogue;

  it("gives a 310-question study set for every state", () => {
    const { study } = setup({ catalogue });
    expect(study.studySet()).toHaveLength(310);
    study.setHomeState("BE");
    expect(study.studySet()).toHaveLength(310);
  });

  it("can run a full mock exam", () => {
    const { study } = setup({ catalogue });
    const { questions } = study.startMockExam();
    for (const n of questions) study.answerMockExam(n, study.question(n).correct);
    expect(study.submitMockExam()).toMatchObject({ score: 33, passed: true });
  });
});
