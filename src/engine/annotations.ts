import type { Catalogue, Question } from "./types";

/** A term as it appears in one question: the exact text there, its base form and its definition. */
export interface TermInQuestion {
  text: string;
  term: string;
  definition: string;
}

/** A piece of question text: plain, or the occurrence of one of the question's terms. */
export type Segment = string | { text: string; term: TermInQuestion };

export interface Annotations {
  explanation(number: string): string | undefined;
  terms(number: string): TermInQuestion[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Checks the hand-written content (src/content/*.yaml, already parsed) against the catalogue and
 * returns explanations and terms by question number. Throws listing every problem found.
 */
export function buildAnnotations(catalogue: Catalogue, termsFile: unknown, explanationsFile: unknown): Annotations {
  const problems: string[] = [];
  const byNumber = new Map<string, Question>(catalogue.questions.map((q) => [q.number, q]));

  const definitions = new Map<string, string>();
  if (termsFile !== null && !isRecord(termsFile)) problems.push("terms.yaml: expected term: definition entries");
  for (const [term, definition] of Object.entries(isRecord(termsFile) ? termsFile : {})) {
    if (typeof definition === "string") definitions.set(term, definition);
    else problems.push(`terms.yaml: ${term}: the definition must be text`);
  }

  const explanations = new Map<string, string>();
  const terms = new Map<string, TermInQuestion[]>();
  if (explanationsFile !== null && !isRecord(explanationsFile)) {
    problems.push("explanations.yaml: expected entries by question number");
  }
  for (const [number, entry] of Object.entries(isRecord(explanationsFile) ? explanationsFile : {})) {
    const problem = (message: string) => problems.push(`explanations.yaml: ${number}: ${message}`);
    const question = byNumber.get(number);
    if (!question) {
      problem("not in the catalogue");
      continue;
    }
    if (entry === null) continue;
    if (!isRecord(entry)) {
      problem("expected explanation and/or terms");
      continue;
    }
    for (const field of Object.keys(entry)) {
      if (field !== "explanation" && field !== "terms") problem(`unknown field "${field}"`);
    }

    if (entry.explanation !== undefined) {
      if (typeof entry.explanation === "string") explanations.set(number, entry.explanation);
      else problem("the explanation must be text");
    }

    // terms: { text in question: base form } or [base form, …] when the text is the base form
    const pairs: [string, unknown][] = Array.isArray(entry.terms)
      ? entry.terms.map((term) => [String(term), term])
      : isRecord(entry.terms)
        ? Object.entries(entry.terms)
        : [];
    if (entry.terms !== undefined && entry.terms !== null && !Array.isArray(entry.terms) && !isRecord(entry.terms)) {
      problem("terms must map text in the question to a term, or list terms");
    }
    const questionText = [question.prompt, ...question.options.map((o) => o.text)];
    const found: TermInQuestion[] = [];
    for (const [text, term] of pairs) {
      if (typeof term !== "string") {
        problem(`"${text}" must name a term`);
        continue;
      }
      if (!text) problem("term text must not be empty");
      else if (!questionText.some((t) => t.includes(text))) problem(`"${text}" does not appear in the prompt or options`);
      const definition = definitions.get(term);
      if (definition === undefined) problem(`"${term}" is not defined in terms.yaml`);
      else found.push({ text, term, definition });
    }
    if (found.length) terms.set(number, found);
  }

  if (problems.length) throw new Error(`Invalid content:\n${problems.join("\n")}`);
  return {
    explanation: (number) => explanations.get(number),
    terms: (number) => terms.get(number) ?? [],
  };
}

/** Splits text into plain parts and non-overlapping term matches, scanning left to right; the longest wins where several start at the same place. */
export function splitByTerms(text: string, terms: TermInQuestion[]): Segment[] {
  const longestFirst = [...terms].sort((a, b) => b.text.length - a.text.length);
  const segments: Segment[] = [];
  let plain = "";
  let i = 0;
  while (i < text.length) {
    const match = longestFirst.find((t) => text.startsWith(t.text, i));
    if (match) {
      if (plain) segments.push(plain);
      plain = "";
      segments.push({ text: match.text, term: match });
      i += match.text.length;
    } else {
      plain += text[i];
      i += 1;
    }
  }
  if (plain || segments.length === 0) segments.push(plain);
  return segments;
}

/** A piece of a prompt: plain text, or a word that negates the question. */
export type NegationSegment = string | { negation: string };

// every form of "kein" and "verbieten", and "nicht"
const NEGATION = /(?<![\p{L}\p{N}])(kein(?:e[mnrs]?)?|verbiet(?:e|est|et|en)|verboten|nicht)(?![\p{L}\p{N}])/giu;

/**
 * Splits a prompt into plain parts and the words that negate it, so those can stand out. Only the
 * sentences that ask (ending in "?" or "…") count: a "nicht" in the story before the question
 * ("… doch er funktioniert nicht.") doesn't turn the question around.
 */
export function splitByNegation(text: string): NegationSegment[] {
  const segments: NegationSegment[] = [];
  const push = (part: NegationSegment) => {
    if (part === "") return;
    const last = segments.length - 1;
    if (typeof part === "string" && typeof segments[last] === "string") segments[last] += part;
    else segments.push(part);
  };
  // sentences with the whitespace after them kept as separate parts
  for (const sentence of text.split(/(?<=[.?!…])(\s+)/)) {
    if (!/[?…]$/.test(sentence)) {
      push(sentence);
      continue;
    }
    sentence.split(NEGATION).forEach((part, i) => push(i % 2 === 1 ? { negation: part } : part));
  }
  return segments;
}
