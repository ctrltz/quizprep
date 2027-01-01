import type { Letter } from "./types";

export interface PracticeEntry {
  number: string;
  /** Whether answering counts toward the learned status (false in free practice). */
  record: boolean;
  /** The option chosen, once answered; an entry without one was skipped (or is still open). */
  chosen?: Letter;
}

/**
 * The questions shown in one practice session, in order, so the user can go back to earlier
 * ones and forward again. Held in memory only: it ends with the page or a change of filters.
 */
export class PracticeSession {
  private entries: PracticeEntry[] = [];
  private index = -1;

  get current(): PracticeEntry | undefined {
    const entry = this.entries[this.index];
    return entry && { ...entry };
  }

  /** The question drawn most recently, wherever the user has gone back to since. */
  get last(): string | undefined {
    return this.entries.at(-1)?.number;
  }

  get canGoBack(): boolean {
    return this.index > 0;
  }

  /** Appends a newly drawn question and makes it current. */
  add(number: string, { record }: { record: boolean }): void {
    this.entries.push({ number, record });
    this.index = this.entries.length - 1;
  }

  /** Remembers the answer to the current question; a question is answered only once. */
  answer(letter: Letter): void {
    const entry = this.entries[this.index];
    if (entry && entry.chosen === undefined) entry.chosen = letter;
  }

  back(): boolean {
    if (!this.canGoBack) return false;
    this.index--;
    return true;
  }

  /** Moves to the next visited question; false when there is none and a new one must be drawn. */
  forward(): boolean {
    if (this.index >= this.entries.length - 1) return false;
    this.index++;
    return true;
  }

  reset(): void {
    this.entries = [];
    this.index = -1;
  }
}
