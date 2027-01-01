/** What the site shows alongside a question; everything is on unless the user turns it off. */
export interface DisplaySettings {
  /** Mark terms in prompts and options, with their definitions on tap. */
  terms: boolean;
  /** Show a question's explanation once it is answered. */
  explanations: boolean;
  /** Show "kein", "verbieten" and "nicht" in red in prompts. */
  negation: boolean;
}

export const DISPLAY_SETTINGS_KEY = "quizprep.display";

export const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = { terms: true, explanations: true, negation: true };

type KeyValueStore = Pick<Storage, "getItem" | "setItem">;

/** Loads the saved settings; anything missing, blocked or invalid falls back to the default. */
export function loadDisplaySettings(storage: KeyValueStore | null): DisplaySettings {
  const settings = { ...DEFAULT_DISPLAY_SETTINGS };
  try {
    const saved: unknown = JSON.parse(storage?.getItem(DISPLAY_SETTINGS_KEY) ?? "null");
    if (typeof saved !== "object" || saved === null) return settings;
    for (const key of Object.keys(settings) as (keyof DisplaySettings)[]) {
      const value = (saved as Record<string, unknown>)[key];
      if (typeof value === "boolean") settings[key] = value;
    }
  } catch {
    // start with the default
  }
  return settings;
}

/** Saves the settings; a convenience only, so a blocked or full storage is ignored. */
export function saveDisplaySettings(storage: KeyValueStore | null, settings: DisplaySettings): void {
  try {
    storage?.setItem(DISPLAY_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // keeps working for this visit
  }
}
