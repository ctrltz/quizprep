export type Letter = "a" | "b" | "c" | "d";
export const LETTERS: readonly Letter[] = ["a", "b", "c", "d"];

export const STATES = {
  BW: "Baden-Württemberg",
  BY: "Bayern",
  BE: "Berlin",
  BB: "Brandenburg",
  HB: "Bremen",
  HH: "Hamburg",
  HE: "Hessen",
  MV: "Mecklenburg-Vorpommern",
  NI: "Niedersachsen",
  NW: "Nordrhein-Westfalen",
  RP: "Rheinland-Pfalz",
  SL: "Saarland",
  SN: "Sachsen",
  ST: "Sachsen-Anhalt",
  SH: "Schleswig-Holstein",
  TH: "Thüringen",
} as const;
export type StateCode = keyof typeof STATES;
export const DEFAULT_HOME_STATE: StateCode = "SN";

export interface Option {
  text: string;
  image?: string;
}

export interface Question {
  /** BAMF question number: "1".."300" or "<state>-<1..10>" */
  number: string;
  kind: "general" | "state";
  state?: StateCode;
  prompt: string;
  options: Option[];
  image?: { src: string; credit?: string };
  correct: Letter;
  category: string;
}

export interface Catalogue {
  source: { catalogue: string; catalogueSha256: string; answers: string };
  questions: Question[];
}

export interface QuestionRecord {
  correct: number;
  wrong: number;
  last: "right" | "wrong";
}

export interface MockExamInProgress {
  questions: string[];
  answers: Record<string, Letter>;
  startedAt: number;
}

export interface MockExamResult {
  startedAt: number;
  finishedAt: number;
  questions: string[];
  answers: Record<string, Letter>;
  score: number;
  passed: boolean;
  timedOut: boolean;
}

export interface Progress {
  version: 1;
  homeState: StateCode;
  records: Record<string, QuestionRecord>;
  starred: string[];
  mockExam: MockExamInProgress | null;
  mockExamResults: MockExamResult[];
}
