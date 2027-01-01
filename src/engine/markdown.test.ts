import { describe, expect, it } from "vitest";
import { parseMarkdown } from "./markdown";

describe("parseMarkdown", () => {
  it("splits paragraphs on blank lines and joins wrapped lines", () => {
    expect(parseMarkdown("Erste Zeile\nweiter.\n\n\nZweiter Absatz.\n")).toEqual([
      { type: "paragraph", inlines: [{ type: "text", text: "Erste Zeile weiter." }] },
      { type: "paragraph", inlines: [{ type: "text", text: "Zweiter Absatz." }] },
    ]);
  });

  it("parses bold, italics and links", () => {
    expect(parseMarkdown("Das ist **wichtig**, *sehr* — [Wikipedia](https://de.wikipedia.org/wiki/Rechtsstaat).")).toEqual([
      {
        type: "paragraph",
        inlines: [
            { type: "text", text: "Das ist " },
            { type: "strong", text: "wichtig" },
            { type: "text", text: ", " },
            { type: "em", text: "sehr" },
            { type: "text", text: " — " },
            { type: "link", text: "Wikipedia", href: "https://de.wikipedia.org/wiki/Rechtsstaat" },
            { type: "text", text: "." },
        ],
      },
    ]);
  });

  it("keeps balanced parentheses in link targets", () => {
    expect(parseMarkdown("[Bundesrat](https://de.wikipedia.org/wiki/Bundesrat_(Deutschland)).")).toEqual([
      {
        type: "paragraph",
        inlines: [
            { type: "link", text: "Bundesrat", href: "https://de.wikipedia.org/wiki/Bundesrat_(Deutschland)" },
            { type: "text", text: "." },
        ],
      },
    ]);
  });

  it("handles Cyrillic text", () => {
    expect(parseMarkdown("**Правовое** государство")).toEqual([
      {
        type: "paragraph",
        inlines: [
            { type: "strong", text: "Правовое" },
            { type: "text", text: " государство" },
        ],
      },
    ]);
  });

  it("keeps unsafe or unmatched markup as plain text", () => {
    expect(parseMarkdown("[x](javascript:alert(1)) und *offen")).toEqual([
      { type: "paragraph", inlines: [{ type: "text", text: "[x](javascript:alert(1)) und *offen" }] },
    ]);
  });

  it("parses a block of - lines as a list", () => {
    expect(parseMarkdown("Die Länder:\n\n- Bayern\n- **Berlin**\n- Sachsen")).toEqual([
      { type: "paragraph", inlines: [{ type: "text", text: "Die Länder:" }] },
      {
        type: "list",
        items: [
          [{ type: "text", text: "Bayern" }],
          [{ type: "strong", text: "Berlin" }],
          [{ type: "text", text: "Sachsen" }],
        ],
      },
    ]);
  });

  it("parses a block of > lines as a quote, joining wrapped lines", () => {
    expect(parseMarkdown("> Die Würde des Menschen\n> ist *unantastbar*.")).toEqual([
      {
        type: "quote",
        inlines: [
          { type: "text", text: "Die Würde des Menschen ist " },
          { type: "em", text: "unantastbar" },
          { type: "text", text: "." },
        ],
      },
    ]);
  });

  it("breaks the line after a trailing backslash, in paragraphs and quotes", () => {
    expect(parseMarkdown("Einigkeit und Recht\\\nund **Freiheit**\nfür alle")).toEqual([
      {
        type: "paragraph",
        inlines: [
          { type: "text", text: "Einigkeit und Recht" },
          { type: "break" },
          { type: "text", text: "und " },
          { type: "strong", text: "Freiheit" },
          { type: "text", text: " für alle" },
        ],
      },
    ]);
    expect(parseMarkdown("> Erste Zeile\\\n> zweite Zeile")).toEqual([
      {
        type: "quote",
        inlines: [{ type: "text", text: "Erste Zeile" }, { type: "break" }, { type: "text", text: "zweite Zeile" }],
      },
    ]);
    expect(parseMarkdown("Erste\nzweite\\\ndritte")).toEqual([
      {
        type: "paragraph",
        inlines: [{ type: "text", text: "Erste zweite" }, { type: "break" }, { type: "text", text: "dritte" }],
      },
    ]);
  });

  it("parses an image block that points at a site image", () => {
    expect(parseMarkdown("![Bundeswappen](images/21-a.webp)")).toEqual([
      { type: "image", alt: "Bundeswappen", src: "images/21-a.webp" },
    ]);
  });

  it("keeps images from anywhere else, or inside a paragraph, as plain text", () => {
    expect(parseMarkdown("![x](https://example.com/a.png)")).toEqual([
      { type: "paragraph", inlines: [{ type: "text", text: "![x](https://example.com/a.png)" }] },
    ]);
    expect(parseMarkdown("![x](../secret.png)")).toEqual([
      { type: "paragraph", inlines: [{ type: "text", text: "![x](../secret.png)" }] },
    ]);
    expect(parseMarkdown("Siehe ![x](images/21-a.webp)")).toEqual([
      { type: "paragraph", inlines: [{ type: "text", text: "Siehe ![x](images/21-a.webp)" }] },
    ]);
  });

  it("returns nothing for empty text", () => {
    expect(parseMarkdown("  \n\n ")).toEqual([]);
  });
});
