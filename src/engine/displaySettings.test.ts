import { describe, expect, it } from "vitest";
import { DEFAULT_DISPLAY_SETTINGS, DISPLAY_SETTINGS_KEY, loadDisplaySettings, saveDisplaySettings } from "./displaySettings";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe("display settings", () => {
  it("shows terms, explanations and negation by default", () => {
    expect(DEFAULT_DISPLAY_SETTINGS).toEqual({ terms: true, explanations: true, negation: true });
    expect(loadDisplaySettings(null)).toEqual(DEFAULT_DISPLAY_SETTINGS);
    expect(loadDisplaySettings(memoryStorage())).toEqual(DEFAULT_DISPLAY_SETTINGS);
  });

  it("keeps each setting separately", () => {
    const storage = memoryStorage();
    saveDisplaySettings(storage, { terms: false, explanations: true, negation: false });
    expect(loadDisplaySettings(storage)).toEqual({ terms: false, explanations: true, negation: false });
    saveDisplaySettings(storage, { terms: true, explanations: false, negation: true });
    expect(loadDisplaySettings(storage)).toEqual({ terms: true, explanations: false, negation: true });
  });

  it("falls back to the default for invalid or missing values", () => {
    expect(loadDisplaySettings(memoryStorage({ [DISPLAY_SETTINGS_KEY]: "not json" }))).toEqual(DEFAULT_DISPLAY_SETTINGS);
    expect(loadDisplaySettings(memoryStorage({ [DISPLAY_SETTINGS_KEY]: "[false]" }))).toEqual(DEFAULT_DISPLAY_SETTINGS);
    expect(loadDisplaySettings(memoryStorage({ [DISPLAY_SETTINGS_KEY]: '{"terms":"no","negation":false}' }))).toEqual({
      terms: true,
      explanations: true,
      negation: false,
    });
  });

  it("ignores storage that throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(loadDisplaySettings(broken)).toEqual(DEFAULT_DISPLAY_SETTINGS);
    expect(() => saveDisplaySettings(broken, DEFAULT_DISPLAY_SETTINGS)).not.toThrow();
  });
});
