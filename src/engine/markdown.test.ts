import { describe, expect, it } from "vitest";
import { parseMarkdown } from "./markdown";

describe("parseMarkdown", () => {
  it("splits paragraphs on blank lines and joins wrapped lines", () => {
    expect(parseMarkdown("Erste Zeile\nweiter.\n\n\nZweiter Absatz.\n")).toEqual([
      [{ type: "text", text: "Erste Zeile weiter." }],
      [{ type: "text", text: "Zweiter Absatz." }],
    ]);
  });

  it("parses bold, italics and links", () => {
    expect(parseMarkdown("Das ist **wichtig**, *sehr* — [Wikipedia](https://de.wikipedia.org/wiki/Rechtsstaat).")).toEqual([
      [
        { type: "text", text: "Das ist " },
        { type: "strong", text: "wichtig" },
        { type: "text", text: ", " },
        { type: "em", text: "sehr" },
        { type: "text", text: " — " },
        { type: "link", text: "Wikipedia", href: "https://de.wikipedia.org/wiki/Rechtsstaat" },
        { type: "text", text: "." },
      ],
    ]);
  });

  it("keeps balanced parentheses in link targets", () => {
    expect(parseMarkdown("[Bundesrat](https://de.wikipedia.org/wiki/Bundesrat_(Deutschland)).")).toEqual([
      [
        { type: "link", text: "Bundesrat", href: "https://de.wikipedia.org/wiki/Bundesrat_(Deutschland)" },
        { type: "text", text: "." },
      ],
    ]);
  });

  it("handles Cyrillic text", () => {
    expect(parseMarkdown("**Правовое** государство")).toEqual([
      [
        { type: "strong", text: "Правовое" },
        { type: "text", text: " государство" },
      ],
    ]);
  });

  it("keeps unsafe or unmatched markup as plain text", () => {
    expect(parseMarkdown("[x](javascript:alert(1)) und *offen")).toEqual([
      [{ type: "text", text: "[x](javascript:alert(1)) und *offen" }],
    ]);
  });

  it("returns nothing for empty text", () => {
    expect(parseMarkdown("  \n\n ")).toEqual([]);
  });
});
