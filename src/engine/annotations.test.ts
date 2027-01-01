import { describe, expect, it } from "vitest";
import realCatalogue from "../data/catalogue.json";
import realExplanations from "../content/explanations.yaml";
import realTerms from "../content/terms.yaml";
import { buildAnnotations, splitByNegation, splitByTerms } from "./annotations";
import { parseMarkdown } from "./markdown";
import type { Catalogue, Question } from "./types";

const question: Question = {
  number: "3",
  kind: "general",
  prompt: "Deutschland ist ein Rechtsstaat. Was ist damit gemeint?",
  options: [
    { text: "Alle müssen sich an die Gesetze halten." },
    { text: "Der Staat muss sich nicht an die Gesetze halten." },
    { text: "Nur Deutsche müssen die Gesetze befolgen." },
    { text: "Die Gerichte machen die Gesetze." },
  ],
  correct: "a",
  category: "Rechtsstaat",
};
const catalogue: Catalogue = {
  source: { catalogue: "test", catalogueSha256: "", answers: "test" },
  questions: [question, { ...question, number: "SN-1", kind: "state", state: "SN" }],
};
const terms = { Rechtsstaat: "Ein Staat, in dem *alle* sich an Gesetze halten.", Gesetz: "Eine Regel des Staates." };

describe("annotations", () => {
  it("has nothing for questions without an entry", () => {
    const annotations = buildAnnotations(catalogue, terms, null);
    expect(annotations.explanation("3")).toBeUndefined();
    expect(annotations.terms("3")).toEqual([]);
  });

  it("treats empty files as no content", () => {
    const annotations = buildAnnotations(catalogue, null, null);
    expect(annotations.terms("3")).toEqual([]);
  });

  it("returns a question's explanation and terms, with each term's base form and definition", () => {
    const annotations = buildAnnotations(catalogue, terms, {
      3: { explanation: "Weil es ein Rechtsstaat ist.", terms: { Rechtsstaat: "Rechtsstaat", Gesetze: "Gesetz" } },
      "SN-1": { terms: ["Rechtsstaat"] },
    });
    expect(annotations.explanation("3")).toBe("Weil es ein Rechtsstaat ist.");
    expect(annotations.terms("3")).toEqual([
      { text: "Rechtsstaat", term: "Rechtsstaat", definition: terms.Rechtsstaat },
      { text: "Gesetze", term: "Gesetz", definition: terms.Gesetz },
    ]);
    // a list is shorthand for terms written in their base form
    expect(annotations.terms("SN-1")).toEqual([{ text: "Rechtsstaat", term: "Rechtsstaat", definition: terms.Rechtsstaat }]);
  });

  it("allows terms that no question uses", () => {
    expect(() => buildAnnotations(catalogue, { ...terms, Wahl: "Abstimmung" }, { 3: { terms: ["Rechtsstaat"] } })).not.toThrow();
  });

  it("rejects an unknown question number", () => {
    expect(() => buildAnnotations(catalogue, terms, { 999: { explanation: "x" } })).toThrow(/999.*not in the catalogue/);
  });

  it("rejects term text that is not in the question's prompt or options", () => {
    expect(() => buildAnnotations(catalogue, terms, { 3: { terms: { Rechtsstaates: "Rechtsstaat" } } })).toThrow(
      /3.*"Rechtsstaates" does not appear/,
    );
    // matching is case-sensitive
    expect(() => buildAnnotations(catalogue, terms, { 3: { terms: { gesetze: "Gesetz" } } })).toThrow(/"gesetze" does not appear/);
  });

  it("rejects a term that is not defined", () => {
    expect(() => buildAnnotations(catalogue, terms, { 3: { terms: { Staat: "Staat" } } })).toThrow(/3.*"Staat" is not defined/);
  });

  it("rejects malformed entries", () => {
    expect(() => buildAnnotations(catalogue, terms, { 3: { explantion: "typo" } })).toThrow(/3.*unknown field "explantion"/);
    expect(() => buildAnnotations(catalogue, terms, { 3: { explanation: 42 } })).toThrow(/3.*explanation/);
    expect(() => buildAnnotations(catalogue, { Rechtsstaat: ["x"] }, null)).toThrow(/Rechtsstaat.*definition/);
    expect(() => buildAnnotations(catalogue, terms, ["3"])).toThrow(/explanations/);
    expect(() => buildAnnotations(catalogue, terms, { 3: { terms: { "": "Gesetz" } } })).toThrow(/3.*must not be empty/);
    expect(() => buildAnnotations(catalogue, terms, { 3: { terms: "Gesetz" } })).toThrow(/3.*terms must/);
    expect(() => buildAnnotations(catalogue, terms, { 3: { terms: {} } })).not.toThrow();
  });

  it("reports every problem at once", () => {
    expect(() => buildAnnotations(catalogue, terms, { 998: {}, 999: {} })).toThrow(/998[\s\S]*999/);
  });

  it("accepts the committed content", () => {
    expect(() => buildAnnotations(realCatalogue as Catalogue, realTerms, realExplanations)).not.toThrow();
  });

  it("only shows images that the site has", () => {
    const siteImages = new Set(Object.keys(import.meta.glob("/public/images/*")).map((path) => path.slice("/public/".length)));
    // every text in the content files; term mappings parse as plain paragraphs
    const texts = (value: unknown): string[] =>
      typeof value === "string" ? [value] : typeof value === "object" && value ? Object.values(value).flatMap(texts) : [];
    const images = [...texts(realTerms), ...texts(realExplanations)]
      .flatMap((text) => parseMarkdown(text))
      .flatMap((block) => (block.type === "image" ? [block.src] : []));
    expect(images.filter((src) => !siteImages.has(src))).toEqual([]);
  });
});

describe("splitByTerms", () => {
  const rechtsstaat = { text: "Rechtsstaat", term: "Rechtsstaat", definition: "d" };
  const gesetze = { text: "Gesetze", term: "Gesetz", definition: "d" };

  it("returns the plain text when there are no terms", () => {
    expect(splitByTerms("Was ist das?", [])).toEqual(["Was ist das?"]);
  });

  it("marks every exact occurrence", () => {
    expect(splitByTerms("Gesetze und Gesetze.", [gesetze])).toEqual([
      { text: "Gesetze", term: gesetze },
      " und ",
      { text: "Gesetze", term: gesetze },
      ".",
    ]);
  });

  it("prefers the longest match when terms start at the same place", () => {
    const bundestag = { text: "Bundestag", term: "Bundestag", definition: "d" };
    const wahl = { text: "Bundestagswahl", term: "Bundestagswahl", definition: "d" };
    expect(splitByTerms("Die Bundestagswahl wählt den Bundestag", [bundestag, wahl])).toEqual([
      "Die ",
      { text: "Bundestagswahl", term: wahl },
      " wählt den ",
      { text: "Bundestag", term: bundestag },
    ]);
  });

  it("handles several terms in one text", () => {
    expect(splitByTerms("Ein Rechtsstaat hat Gesetze", [gesetze, rechtsstaat])).toEqual([
      "Ein ",
      { text: "Rechtsstaat", term: rechtsstaat },
      " hat ",
      { text: "Gesetze", term: gesetze },
    ]);
  });
});

describe("splitByNegation", () => {
  it("marks every form of kein and verbieten, and nicht", () => {
    expect(splitByNegation("Was ist keine staatliche Gewalt?")).toEqual(["Was ist ", { negation: "keine" }, " staatliche Gewalt?"]);
    expect(splitByNegation("Was verbietet das Grundgesetz?")).toEqual(["Was ", { negation: "verbietet" }, " das Grundgesetz?"]);
    expect(splitByNegation("Die deutschen Gesetze verbieten …")).toEqual(["Die deutschen Gesetze ", { negation: "verbieten" }, " …"]);
    expect(splitByNegation("Wann kann eine Partei verboten werden?")).toEqual(["Wann kann eine Partei ", { negation: "verboten" }, " werden?"]);
    expect(splitByNegation("Was steht nicht im Grundgesetz?")).toEqual(["Was steht ", { negation: "nicht" }, " im Grundgesetz?"]);
    expect(splitByNegation("Kein Land?")).toEqual([{ negation: "Kein" }, " Land?"]);
  });

  it("leaves words that merely contain them alone", () => {
    expect(splitByNegation("Was ist ein kleines Bundesland?")).toEqual(["Was ist ein kleines Bundesland?"]);
    expect(splitByNegation("Keinesfalls Verbieter, nichts?")).toEqual(["Keinesfalls Verbieter, nichts?"]);
  });

  it("only marks the sentences that ask", () => {
    expect(splitByNegation("Er funktioniert nicht. Der Fernseher ist kaputt. Was können Sie machen?")).toEqual([
      "Er funktioniert nicht. Der Fernseher ist kaputt. Was können Sie machen?",
    ]);
    expect(splitByNegation("Eine Frau verliert ihre Arbeit. Was darf nicht der Grund sein?")).toEqual([
      "Eine Frau verliert ihre Arbeit. Was darf ",
      { negation: "nicht" },
      " der Grund sein?",
    ]);
  });
});
