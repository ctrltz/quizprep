import {
  type Catalogue,
  DEFAULT_HOME_STATE,
  LETTERS,
  type Letter,
  type MockExamInProgress,
  type MockExamResult,
  type Progress,
  type Question,
  type QuestionRecord,
  STATES,
  type StateCode,
} from "./types";

export const MOCK_EXAM_GENERAL = 30;
export const MOCK_EXAM_STATE = 3;
export const MOCK_EXAM_DURATION_MS = 60 * 60 * 1000;
export const PASS_MARK = 17;
export const BASE_CORRECT_ANSWERS = 3;
export const REPEAT_CHANCE = 0.2;

export interface StudyDeps {
  /** Returns a number in [0, 1). */
  random: () => number;
  /** Returns the current time in milliseconds. */
  now: () => number;
}

export interface PracticeOptions {
  kind?: "general" | "state";
  category?: string;
  order?: "random" | "number";
  starredOnly?: boolean;
  /** Draw from learned questions too (practising after everything is learned). */
  includeLearned?: boolean;
  /** The question just shown; avoided when another candidate exists, and the cursor for number order. */
  previous?: string;
}

export type PracticePick =
  | { type: "question"; number: string }
  | { type: "allLearned" }
  | { type: "empty" };

export interface LearnedStatus {
  correct: number;
  required: number;
  learned: boolean;
}

export type GridStatus = "unseen" | "right" | "wrong";

export interface MockExamView {
  questions: string[];
  answers: Record<string, Letter>;
  startedAt: number;
  deadline: number;
  remainingMs: number;
}

export interface Overview {
  total: number;
  seen: number;
  learned: number;
  starred: number;
  recentResults: MockExamResult[];
}

export interface CategoryStats {
  category: string;
  total: number;
  seen: number;
  learned: number;
}

export type ImportResult = { ok: true } | { ok: false; error: string };

export function emptyProgress(): Progress {
  return {
    version: 1,
    homeState: DEFAULT_HOME_STATE,
    records: {},
    starred: [],
    mockExam: null,
    mockExamResults: [],
  };
}

/**
 * The study engine: every rule of the site (study set, learned rule, practice order, stars,
 * mock exams, overview, export/import/reset) behind one interface. Screens are thin views over it.
 */
export class Study {
  private state: Progress;
  private readonly byNumber: Map<string, Question>;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly catalogue: Catalogue,
    progress: Progress,
    private readonly deps: StudyDeps,
  ) {
    this.byNumber = new Map(catalogue.questions.map((q) => [q.number, q]));
    this.state = structuredClone(progress);
    this.expireMockExam();
  }

  /** The serialisable progress state, to persist after every change. */
  get progress(): Progress {
    return structuredClone(this.state);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private changed(): void {
    for (const listener of this.listeners) listener();
  }

  // --- catalogue and study set ---

  question(number: string): Question {
    const question = this.byNumber.get(number);
    if (!question) throw new Error(`unknown question ${number}`);
    return question;
  }

  get homeState(): StateCode {
    return this.state.homeState;
  }

  setHomeState(state: StateCode): void {
    if (!Object.hasOwn(STATES, state)) throw new Error(`unknown state ${state}`);
    this.state.homeState = state;
    this.changed();
  }

  /** All general questions plus the home state's state questions, in catalogue order. */
  studySet(): Question[] {
    return this.catalogue.questions.filter((q) => q.kind === "general" || q.state === this.state.homeState);
  }

  categories(): string[] {
    return [...new Set(this.studySet().map((q) => q.category))].sort((a, b) => a.localeCompare(b, "de"));
  }

  // --- answers and the learned rule ---

  /** Checks an answer and, unless record is false, counts it toward the question's learned status. */
  answer(number: string, letter: Letter, { record = true }: { record?: boolean } = {}): boolean {
    this.expireMockExam(); // an expired exam's older answers must not land after this one
    const isCorrect = this.question(number).correct === letter;
    if (record) {
      this.record(number, isCorrect);
      this.changed();
    }
    return isCorrect;
  }

  private record(number: string, isCorrect: boolean): void {
    const previous: QuestionRecord = this.state.records[number] ?? { correct: 0, wrong: 0, last: "right" };
    this.state.records[number] = {
      correct: previous.correct + (isCorrect ? 1 : 0),
      wrong: previous.wrong + (isCorrect ? 0 : 1),
      last: isCorrect ? "right" : "wrong",
    };
  }

  learnedStatus(number: string): LearnedStatus {
    this.expireMockExam();
    const record = this.state.records[number];
    const correct = record?.correct ?? 0;
    const required = BASE_CORRECT_ANSWERS + (record?.wrong ?? 0);
    return { correct, required, learned: correct >= required };
  }

  isLearned(number: string): boolean {
    return this.learnedStatus(number).learned;
  }

  isSeen(number: string): boolean {
    return number in this.state.records;
  }

  // --- practice ---

  nextPracticeQuestion(options: PracticeOptions = {}): PracticePick {
    this.expireMockExam();
    let pool = this.studySet();
    if (options.kind) pool = pool.filter((q) => q.kind === options.kind);
    if (options.category) pool = pool.filter((q) => q.category === options.category);
    if (options.starredOnly) pool = pool.filter((q) => this.isStarred(q.number));
    if (pool.length === 0) return { type: "empty" };

    const includeLearned = options.includeLearned || options.starredOnly;
    const candidates = includeLearned ? pool : pool.filter((q) => !this.isLearned(q.number));
    if (candidates.length === 0) return { type: "allLearned" };

    if (options.order === "number") {
      const start = options.previous ? pool.findIndex((q) => q.number === options.previous) + 1 : 0;
      const ordered = [...pool.slice(start), ...pool.slice(0, start)];
      const next = ordered.find((q) => candidates.includes(q));
      return { type: "question", number: next!.number };
    }

    const fresh = candidates.filter((q) => q.number !== options.previous);
    const choices = fresh.length > 0 ? fresh : candidates;
    if (options.includeLearned && !options.starredOnly) {
      return { type: "question", number: this.pick(choices).number };
    }
    const unseen = choices.filter((q) => !this.isSeen(q.number));
    const seen = choices.filter((q) => this.isSeen(q.number));
    const fromSeen = seen.length > 0 && (unseen.length === 0 || this.deps.random() < REPEAT_CHANCE);
    return { type: "question", number: this.pick(fromSeen ? seen : unseen).number };
  }

  private pick<T>(items: T[]): T {
    return items[Math.floor(this.deps.random() * items.length)];
  }

  // --- stars ---

  isStarred(number: string): boolean {
    return this.state.starred.includes(number);
  }

  star(number: string): void {
    this.question(number);
    if (!this.isStarred(number)) {
      this.state.starred.push(number);
      this.changed();
    }
  }

  unstar(number: string): void {
    if (this.isStarred(number)) {
      this.state.starred = this.state.starred.filter((n) => n !== number);
      this.changed();
    }
  }

  // --- mock exam ---

  /** The mock exam in progress, or null. Submits it first if its time has run out. */
  mockExam(): MockExamView | null {
    this.expireMockExam();
    const exam = this.state.mockExam;
    if (!exam) return null;
    const deadline = exam.startedAt + MOCK_EXAM_DURATION_MS;
    return {
      questions: [...exam.questions],
      answers: { ...exam.answers },
      startedAt: exam.startedAt,
      deadline,
      remainingMs: Math.max(0, deadline - this.deps.now()),
    };
  }

  startMockExam(): MockExamView {
    this.expireMockExam();
    if (this.state.mockExam) throw new Error("a mock exam is already in progress");
    const set = this.studySet();
    const general = this.sample(set.filter((q) => q.kind === "general"), MOCK_EXAM_GENERAL);
    const state = this.sample(set.filter((q) => q.kind === "state"), MOCK_EXAM_STATE);
    this.state.mockExam = {
      questions: [...general, ...state].map((q) => q.number),
      answers: {},
      startedAt: this.deps.now(),
    };
    this.changed();
    return this.mockExam()!;
  }

  private sample<T>(items: T[], count: number): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.deps.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, count);
  }

  /** Sets or changes an answer. Returns false if no exam is running (e.g. it just timed out). */
  answerMockExam(number: string, letter: Letter): boolean {
    this.expireMockExam();
    const exam = this.state.mockExam;
    if (!exam) return false;
    if (!exam.questions.includes(number)) throw new Error(`${number} is not in this mock exam`);
    if (!LETTERS.includes(letter)) throw new Error(`invalid option ${letter}`);
    exam.answers[number] = letter;
    this.changed();
    return true;
  }

  submitMockExam(): MockExamResult {
    this.expireMockExam();
    if (!this.state.mockExam) {
      const last = this.state.mockExamResults[0];
      if (last) return last; // it timed out: the result already exists
      throw new Error("no mock exam in progress");
    }
    const result = this.finishMockExam(this.state.mockExam, this.deps.now(), false);
    this.changed();
    return result;
  }

  /** Submits the running exam if its 60 minutes are over. */
  private expireMockExam(): void {
    const exam = this.state.mockExam;
    if (exam && this.deps.now() >= exam.startedAt + MOCK_EXAM_DURATION_MS) {
      this.finishMockExam(exam, exam.startedAt + MOCK_EXAM_DURATION_MS, true);
      this.changed();
    }
  }

  private finishMockExam(exam: MockExamInProgress, finishedAt: number, timedOut: boolean): MockExamResult {
    let score = 0;
    for (const number of exam.questions) {
      const letter = exam.answers[number];
      if (!letter) continue; // unanswered: wrong in the exam, but not recorded as a wrong answer
      const isCorrect = this.question(number).correct === letter;
      if (isCorrect) score++;
      this.record(number, isCorrect);
    }
    const result: MockExamResult = {
      startedAt: exam.startedAt,
      finishedAt,
      questions: [...exam.questions],
      answers: { ...exam.answers },
      score,
      passed: score >= PASS_MARK,
      timedOut,
    };
    this.state.mockExam = null;
    this.state.mockExamResults.unshift(result);
    return result;
  }

  /** Past mock exam results, newest first. */
  mockExamResults(): MockExamResult[] {
    this.expireMockExam();
    return structuredClone(this.state.mockExamResults);
  }

  // --- browse and overview ---

  grid(): { number: string; status: GridStatus; starred: boolean }[] {
    this.expireMockExam();
    return this.studySet().map((q) => ({
      number: q.number,
      status: this.state.records[q.number]?.last ?? "unseen",
      starred: this.isStarred(q.number),
    }));
  }

  overview(recent = 5): Overview {
    this.expireMockExam();
    const set = this.studySet();
    return {
      total: set.length,
      seen: set.filter((q) => this.isSeen(q.number)).length,
      learned: set.filter((q) => this.isLearned(q.number)).length,
      starred: set.filter((q) => this.isStarred(q.number)).length,
      recentResults: this.mockExamResults().slice(0, recent),
    };
  }

  /** Seen and learned counts per category of the study set, in the order of categories(). */
  categoryStats(): CategoryStats[] {
    this.expireMockExam();
    const set = this.studySet();
    return this.categories().map((category) => {
      const questions = set.filter((q) => q.category === category);
      return {
        category,
        total: questions.length,
        seen: questions.filter((q) => this.isSeen(q.number)).length,
        learned: questions.filter((q) => this.isLearned(q.number)).length,
      };
    });
  }

  // --- export, import, reset ---

  exportProgress(): string {
    return JSON.stringify(this.state, null, 1);
  }

  importProgress(text: string): ImportResult {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, error: "Die Datei ist kein gültiges JSON." };
    }
    const error = validateProgress(parsed, this.byNumber);
    if (error) return { ok: false, error: `Die Datei ist keine gültige Fortschrittsdatei: ${error}` };
    this.state = structuredClone(parsed as Progress);
    this.expireMockExam();
    this.changed();
    return { ok: true };
  }

  /** Clears answers and mock exams; keeps stars and home state. */
  reset(): void {
    this.state = { ...emptyProgress(), homeState: this.state.homeState, starred: [...this.state.starred] };
    this.changed();
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown) => Number.isInteger(value) && (value as number) >= 0;
const isLetter = (value: unknown) => LETTERS.includes(value as Letter);
/** A timestamp the UI can format (Intl throws on out-of-range dates). */
const isTime = (value: unknown) => typeof value === "number" && !Number.isNaN(new Date(value).getTime());

/** Returns a description of the first problem, or null if the value is valid progress. */
export function validateProgress(value: unknown, questions: Map<string, Question>): string | null {
  if (!isObject(value)) return "kein Objekt";
  if (value.version !== 1) return `unbekannte Version ${String(value.version)}`;
  if (typeof value.homeState !== "string" || !Object.hasOwn(STATES, value.homeState)) return "ungültiges Bundesland";
  if (!isObject(value.records)) return "ungültige Antworten";
  for (const [number, record] of Object.entries(value.records)) {
    if (!questions.has(number)) return `unbekannte Frage ${number}`;
    if (!isObject(record) || !isCount(record.correct) || !isCount(record.wrong)) return `ungültige Antworten zu ${number}`;
    if (record.last !== "right" && record.last !== "wrong") return `ungültige Antworten zu ${number}`;
  }
  if (!Array.isArray(value.starred) || !value.starred.every((n) => questions.has(n as string))) {
    return "ungültige Sterne";
  }
  const validExam = (exam: unknown) =>
    isObject(exam) &&
    Array.isArray(exam.questions) &&
    exam.questions.length === MOCK_EXAM_GENERAL + MOCK_EXAM_STATE &&
    new Set(exam.questions).size === exam.questions.length &&
    exam.questions.every((n) => questions.has(n as string)) &&
    isObject(exam.answers) &&
    Object.entries(exam.answers).every(([n, l]) => (exam.questions as string[]).includes(n) && isLetter(l)) &&
    isTime(exam.startedAt);
  if (value.mockExam !== null && !validExam(value.mockExam)) return "ungültige laufende Prüfung";
  if (!Array.isArray(value.mockExamResults)) return "ungültige Prüfungsergebnisse";
  for (const result of value.mockExamResults) {
    if (
      !validExam(result) ||
      !isTime(result.finishedAt) ||
      !isCount(result.score) ||
      typeof result.passed !== "boolean" ||
      typeof result.timedOut !== "boolean"
    ) {
      return "ungültige Prüfungsergebnisse";
    }
  }
  return null;
}
