import { emptyProgress, validateProgress } from "./study";
import type { Catalogue, Progress } from "./types";

export const STORAGE_KEY = "quizprep.progress";

type KeyValueStore = Pick<Storage, "getItem" | "setItem">;

/** Loads saved progress; missing, blocked or invalid storage starts fresh instead of failing. */
export function loadProgress(storage: KeyValueStore | null, catalogue: Catalogue): Progress {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    if (!text) return emptyProgress();
    const parsed: unknown = JSON.parse(text);
    const questions = new Map(catalogue.questions.map((q) => [q.number, q]));
    return validateProgress(parsed, questions) === null ? (parsed as Progress) : emptyProgress();
  } catch {
    return emptyProgress();
  }
}

/** Saves progress; returns false if storage is unavailable or full. */
export function saveProgress(storage: KeyValueStore | null, progress: Progress): boolean {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(progress));
    return storage != null;
  } catch {
    return false;
  }
}
