import type { Annotations, TermInQuestion } from "../engine/annotations";
import type { DisplaySettings } from "../engine/displaySettings";
import { PracticeSession } from "../engine/practiceSession";
import { MOCK_EXAM_GENERAL, MOCK_EXAM_STATE, PASS_MARK, type PracticeOptions, type Study } from "../engine/study";
import { type Letter, type MockExamResult, STATES, type StateCode } from "../engine/types";
import { fill, h, link } from "./dom";
import { explanationCard } from "./annotations";
import { answerableQuestion, questionBody, questionLabel, starButton } from "./question";
import regierungDiagram from "../content/notes/regierung.svg?raw";
import bundeslaenderMap from "../content/notes/bundeslaender.svg?raw";

export interface Screen {
  title: string;
  content: HTMLElement;
  /** Called when the screen is left (e.g. to stop timers). */
  dispose?: () => void;
}

export interface Context {
  study: Study;
  annotations: Annotations;
  /** What to show alongside questions outside the mock exam; change it, then call saveDisplay. */
  display: DisplaySettings;
  saveDisplay: () => void;
  navigate: (hash: string) => void;
}

/** A question's terms, explanation and negation marks, as far as the display settings allow. */
function annotationsFor({ annotations, display }: Context, number: string): {
  terms: TermInQuestion[];
  explanation: string | undefined;
  highlightNegation: boolean;
} {
  return {
    terms: display.terms ? annotations.terms(number) : [],
    explanation: display.explanations ? annotations.explanation(number) : undefined,
    highlightNegation: display.negation,
  };
}

const dateFormat = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" });

/** Results are linked by start time, which stays stable when a newer result is added. */
const resultHref = (startedAt: number) => `#/pruefung/ergebnis/${startedAt}`;

function resultLine(result: MockExamResult): HTMLElement {
  return h(
    "li",
    {},
    h(
      "a",
      { href: resultHref(result.startedAt) },
      h("span", {}, dateFormat.format(result.finishedAt)),
      h(
        "span",
        { class: result.passed ? "badge right" : "badge wrong" },
        `${result.score}/33 · ${result.passed ? "bestanden" : "nicht bestanden"}`,
      ),
    ),
  );
}

// --- start page ---

export function startScreen({ study }: Context): Screen {
  const overview = study.overview();
  const exam = study.mockExam();
  return {
    title: "Leben in Deutschland",
    content: h(
      "div",
      { class: "stack" },
      h(
        "section",
        { class: "stats" },
        stat(`${overview.seen}/${overview.total}`, "gesehen", STATS_HREF),
        stat(`${overview.learned}`, "gelernt", STATS_HREF),
        stat(`${overview.starred}`, "markiert"),
      ),
      exam ? link("#/pruefung", "Laufende Prüfung fortsetzen", "button primary") : null,
      h(
        "nav",
        { class: "menu" },
        link("#/ueben", "Üben", "button primary"),
        link("#/markiert", "Markierte Fragen üben"),
        link("#/fragen", "Alle Fragen"),
        link("#/notizen", "Notizen"),
        exam ? null : link("#/pruefung", "Prüfung simulieren"),
        link("#/einstellungen", "Einstellungen"),
      ),
      overview.recentResults.length
        ? h(
            "section",
            {},
            h("h2", {}, "Letzte Prüfungen"),
            h("ul", { class: "results" }, overview.recentResults.map(resultLine)),
          )
        : null,
      h("p", { class: "muted small" }, `Bundesland: ${STATES[study.homeState]}`),
    ),
  };
}

const STATS_HREF = "#/statistik";

// --- notes ---

export function notesScreen(): Screen {
  return {
    title: "Notizen",
    content: h(
      "nav",
      { class: "menu" },
      link("#/notizen/regierung", "Regierung"),
      link("#/notizen/bundeslaender", "Bundesländer"),
    ),
  };
}

export function governmentNoteScreen(): Screen {
  const diagram = h("figure", { class: "note-diagram" });
  diagram.innerHTML = regierungDiagram; // a bundled file from src/content, not user input
  return {
    title: "Regierung",
    content: h(
      "div",
      { class: "stack" },
      h(
        "p",
        { class: "muted small" },
        "Von links nach rechts die drei Staatsgewalten, von oben nach unten die drei Ebenen: Bund, Länder und Gemeinden.",
      ),
      diagram,
    ),
  };
}

const ZONES: [string, string, string][] = [
  ["z-us", "amerikanisch", "Bayern, Hessen, Bremen, Norden von Baden-Württemberg"],
  ["z-uk", "britisch", "Schleswig-Holstein, Hamburg, Niedersachsen, Nordrhein-Westfalen"],
  ["z-fr", "französisch", "Rheinland-Pfalz, Saarland, Süden von Baden-Württemberg"],
  ["z-su", "sowjetisch", "Mecklenburg-Vorpommern, Brandenburg, Sachsen-Anhalt, Thüringen, Sachsen"],
];

export function statesNoteScreen(): Screen {
  const map = h(
    "figure",
    { class: "note-map" },
    h(
      "figcaption",
      { class: "muted small stack" },
      h(
        "div",
        { class: "zones-info stack" },
        h(
          "ul",
          { class: "zone-legend" },
          ZONES.map(([zone, label, states]) =>
            h("li", {}, h("span", { class: `swatch ${zone}` }), h("span", {}, h("strong", {}, label), ": " + states)),
          ),
        ),
        h(
          "p",
          {},
          "Die Grenze in Baden-Württemberg ist ungefähr. " +
            "Berlin wurde von allen vier Mächten gemeinsam verwaltet und in vier Sektoren geteilt; der Ostsektor war sowjetisch. " +
            "Aus den drei westlichen Zonen entstand 1949 die Bundesrepublik, aus der sowjetischen die DDR.",
        ),
      ),
      h("p", {}, "© EuroGeographics bezüglich der Verwaltungsgrenzen"),
    ),
  );
  map.insertAdjacentHTML("afterbegin", bundeslaenderMap); // a bundled file from src/content, not user input
  return {
    title: "Bundesländer",
    content: h(
      "div",
      { class: "stack" },
      h("p", { class: "muted small" }, "Deutschland hat 16 Bundesländer. Drei davon sind Stadtstaaten: Berlin, Hamburg und Bremen."),
      h(
        "label",
        { class: "toggle" },
        h("input", {
          type: "checkbox",
          onchange: (event: Event) => map.classList.toggle("zones", (event.target as HTMLInputElement).checked),
        }),
        h(
          "span",
          {},
          h("span", {}, "Besatzungszonen zeigen"),
          h("span", { class: "muted small" }, "Welche Macht die Länder nach dem Zweiten Weltkrieg (1945–1949) besetzt hatte."),
        ),
      ),
      map,
    ),
  };
}

function stat(value: string, label: string, href?: string): HTMLElement {
  return h(href ? "a" : "div", { class: "stat", href }, h("strong", {}, value), h("span", {}, label));
}

// --- statistics per category ---

export function statsScreen({ study }: Context): Screen {
  const overview = study.overview();
  const all = { category: "Alle Themen", total: overview.total, seen: overview.seen, learned: overview.learned };
  return {
    title: "Statistik",
    content: h(
      "div",
      { class: "stack" },
      h(
        "p",
        { class: "legend muted small" },
        h("span", { class: "swatch learned" }), "gelernt ",
        h("span", { class: "swatch seen" }), "gesehen ",
        h("span", { class: "swatch" }), "neu",
      ),
      h("ul", { class: "category-stats" }, categoryRow(all, "total"), study.categoryStats().map((c) => categoryRow(c))),
    ),
  };
}

function categoryRow(
  { category, total, seen, learned }: { category: string; total: number; seen: number; learned: number },
  className?: string,
): HTMLElement {
  const percent = (n: number) => `${total ? (n / total) * 100 : 0}%`;
  return h(
    "li",
    { class: className },
    h(
      "div",
      { class: "category-head" },
      h("span", {}, category),
      h("span", { class: "muted small" }, `${seen}/${total} gesehen · ${learned} gelernt`),
    ),
    h(
      "div",
      { class: "bar", role: "img", "aria-label": `${seen} von ${total} gesehen, ${learned} gelernt` },
      h("span", { class: "learned", style: `width: ${percent(learned)}` }),
      h("span", { class: "seen", style: `width: ${percent(seen - learned)}` }),
    ),
  );
}

// --- practice ---

const PRACTICE_SETTINGS_KEY = "quizprep.practice";

function loadPracticeSettings(): PracticeOptions {
  try {
    return JSON.parse(localStorage.getItem(PRACTICE_SETTINGS_KEY) ?? "{}") as PracticeOptions;
  } catch {
    return {};
  }
}

function savePracticeSettings(options: PracticeOptions): void {
  try {
    localStorage.setItem(
      PRACTICE_SETTINGS_KEY,
      JSON.stringify({ kind: options.kind, category: options.category, order: options.order }),
    );
  } catch {
    // a convenience only
  }
}

export function practiceScreen(ctx: Context, { starredOnly = false } = {}): Screen {
  const { study } = ctx;
  const settings: PracticeOptions = starredOnly ? {} : loadPracticeSettings();
  let includeLearned = false;
  const session = new PracticeSession();
  /** Showing the "all learned" card, one step past the last question in the session. */
  let pastEnd = false;
  const area = h("div", { class: "stack" });

  const filters = starredOnly ? null : practiceFilters(study, settings, () => {
    savePracticeSettings(settings);
    includeLearned = false;
    session.reset();
    pastEnd = false;
    draw();
  });

  function back() {
    if (pastEnd) pastEnd = false;
    else if (!session.back()) return;
    show();
  }

  function advance() {
    if (session.forward()) show();
    else draw();
  }

  function nav(skip: HTMLButtonElement | null): HTMLElement {
    const canGoBack = pastEnd ? session.current !== undefined : session.canGoBack;
    return h(
      "nav",
      { class: "row", "aria-label": "Fragen" },
      h("button", { type: "button", class: "button", disabled: !canGoBack, onclick: back }, "← Zurück"),
      skip,
    );
  }

  function draw() {
    const pick = study.nextPracticeQuestion({ ...settings, starredOnly, includeLearned, previous: session.last });
    if (pick.type === "empty") {
      pastEnd = session.current !== undefined; // e.g. the last starred question was just unstarred
      fill(area,
        h(
          "p",
          { class: "card" },
          starredOnly
            ? "Du hast noch keine Fragen markiert. Markiere schwierige Fragen mit ☆, um sie hier zu üben."
            : "Keine Fragen für diese Auswahl.",
        ),
        pastEnd ? nav(null) : null,
      );
      return;
    }
    if (pick.type === "allLearned") {
      pastEnd = true;
      fill(area,
        h(
          "section",
          { class: "card center stack" },
          h("p", { class: "celebrate" }, "Alles gelernt 🎉"),
          link("#/pruefung", "Prüfung simulieren", "button primary"),
          h(
            "button",
            {
              type: "button",
              class: "button",
              onclick: () => {
                includeLearned = true;
                pastEnd = false;
                draw();
              },
            },
            "Gelernte Fragen trotzdem üben",
          ),
        ),
        nav(null),
      );
      return;
    }
    session.add(pick.number, { record: !includeLearned || starredOnly });
    show();
  }

  function show() {
    const entry = session.current!;
    const skip =
      entry.chosen === undefined
        ? h("button", { type: "button", class: "button", onclick: advance }, "Überspringen →")
        : null;
    fill(area,
      answerableQuestion(study, study.question(entry.number), {
        record: entry.record,
        chosen: entry.chosen,
        onAnswer: (letter) => {
          session.answer(letter);
          skip?.remove();
        },
        onNext: advance,
        ...annotationsFor(ctx, entry.number),
      }),
      nav(skip),
      entry.record ? null : h("p", { class: "muted small" }, "Freies Üben: Antworten werden nicht gezählt."),
    );
  }

  draw();
  return {
    title: starredOnly ? "Markierte Fragen" : "Üben",
    content: h("div", { class: "stack" }, filters, area),
  };
}

function practiceFilters(study: Study, settings: PracticeOptions, onChange: () => void): HTMLElement {
  const select = (label: string, value: string | undefined, options: [string, string][], set: (v: string) => void) =>
    h(
      "label",
      {},
      h("span", {}, label),
      h(
        "select",
        {
          onchange: (event: Event) => {
            set((event.target as HTMLSelectElement).value);
            onChange();
          },
        },
        options.map(([v, text]) => h("option", { value: v, selected: v === (value ?? "") }, text)),
      ),
    );
  return h(
    "details",
    { class: "filters" },
    h("summary", {}, "Auswahl"),
    h(
      "div",
      { class: "filter-grid" },
      select(
        "Fragen",
        settings.kind,
        [
          ["", "Alle"],
          ["general", "Allgemeine Fragen"],
          ["state", "Landesfragen"],
        ],
        (v) => (settings.kind = (v || undefined) as PracticeOptions["kind"]),
      ),
      select(
        "Thema",
        settings.category,
        [["", "Alle Themen"], ...study.categories().map((c): [string, string] => [c, c])],
        (v) => (settings.category = v || undefined),
      ),
      select(
        "Reihenfolge",
        settings.order,
        [
          ["", "Zufällig"],
          ["number", "Nach Nummer"],
        ],
        (v) => (settings.order = (v || undefined) as PracticeOptions["order"]),
      ),
    ),
  );
}

// --- browse ---

export function browseScreen({ study }: Context): Screen {
  const grid = study.grid();
  const statusText = { unseen: "noch nicht beantwortet", right: "zuletzt richtig", wrong: "zuletzt falsch" };
  const cells = (kind: "general" | "state") =>
    h(
      "div",
      { class: "grid" },
      grid
        .filter((cell) => study.question(cell.number).kind === kind)
        .map((cell) =>
          h(
            "a",
            {
              href: `#/frage/${cell.number}`,
              class: `cell ${cell.status}`,
              title: `${cell.number}: ${statusText[cell.status]}${cell.starred ? ", markiert" : ""}`,
            },
            cell.number.replace(/^[A-Z]{2}-/, ""),
            cell.starred ? h("span", { class: "cell-star", "aria-label": "markiert" }, "★") : null,
          ),
        ),
    );
  return {
    title: "Alle Fragen",
    content: h(
      "div",
      { class: "stack" },
      h(
        "p",
        { class: "legend muted small" },
        h("span", { class: "cell-key unseen" }), " offen ",
        h("span", { class: "cell-key right" }), " zuletzt richtig ",
        h("span", { class: "cell-key wrong" }), " zuletzt falsch ",
        "★ markiert",
      ),
      h("h2", {}, "Allgemeine Fragen"),
      cells("general"),
      h("h2", {}, `Landesfragen ${STATES[study.homeState]}`),
      cells("state"),
    ),
  };
}

export function singleQuestionScreen(ctx: Context, number: string): Screen {
  const { study } = ctx;
  const set = study.studySet();
  const index = set.findIndex((q) => q.number === number);
  if (index < 0) return notFound();
  const neighbour = (offset: number) => set[(index + offset + set.length) % set.length].number;
  return {
    title: questionLabel(set[index]),
    content: h(
      "div",
      { class: "stack" },
      answerableQuestion(study, set[index], annotationsFor(ctx, number)),
      h(
        "nav",
        { class: "row" },
        h("a", { href: `#/frage/${neighbour(-1)}`, class: "button", "aria-label": "Vorherige Frage" }, "←"),
        link("#/fragen", "Übersicht"),
        h("a", { href: `#/frage/${neighbour(1)}`, class: "button", "aria-label": "Nächste Frage" }, "→"),
      ),
    ),
  };
}

// --- mock exam ---

function formatTime(ms: number): string {
  const total = Math.ceil(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function examScreen(ctx: Context, position: number): Screen {
  const { study, navigate } = ctx;
  const exam = study.mockExam();
  if (!exam) {
    return {
      title: "Prüfung simulieren",
      content: h(
        "section",
        { class: "card stack" },
        h(
          "p",
          {},
          `${MOCK_EXAM_GENERAL + MOCK_EXAM_STATE} zufällige Fragen (${MOCK_EXAM_GENERAL} allgemeine, ${MOCK_EXAM_STATE} aus ${STATES[study.homeState]}), 60 Minuten. Bestanden ab ${PASS_MARK} richtigen Antworten.`,
        ),
        h("p", { class: "muted" }, "Während der Prüfung gibt es keine Rückmeldung. Du kannst zwischen den Fragen wechseln und Antworten ändern."),
        h(
          "button",
          {
            type: "button",
            class: "button primary",
            onclick: () => {
              study.startMockExam();
              navigate("#/pruefung/1");
            },
          },
          "Prüfung starten",
        ),
      ),
    };
  }

  const count = exam.questions.length;
  const current = Math.min(Math.max(position, 1), count);
  const number = exam.questions[current - 1];
  const timer = h("span", { class: "timer", role: "timer" }, formatTime(exam.remainingMs));
  const finishIfOver = () => {
    const running = study.mockExam();
    if (!running) {
      navigate(resultHref(exam.startedAt));
      return;
    }
    timer.textContent = formatTime(running.remainingMs);
    timer.classList.toggle("urgent", running.remainingMs < 5 * 60 * 1000);
  };
  const interval = window.setInterval(finishIfOver, 1000);

  const body = h("div");
  const navigator = h("nav", { class: "exam-nav", "aria-label": "Fragen der Prüfung" });
  const renderNavigator = () => {
    const answers = study.mockExam()?.answers ?? {};
    navigator.replaceChildren(
      ...exam.questions.map((n, i) =>
        h(
          "a",
          {
            href: `#/pruefung/${i + 1}`,
            class: `cell ${answers[n] ? "answered" : "unseen"}${i + 1 === current ? " current" : ""}`,
            "aria-label": `Frage ${i + 1}${answers[n] ? ", beantwortet" : ""}`,
          },
          String(i + 1),
        ),
      ),
    );
  };
  const renderBody = () => {
    const chosen = study.mockExam()?.answers[number];
    body.replaceChildren(
      h(
        "section",
        { class: "card" },
        h("header", { class: "card-header" }, h("span", { class: "muted" }, `Frage ${current} von ${count}`)),
        questionBody({
          question: study.question(number),
          chosen,
          reveal: false,
          highlightNegation: false,
          onChoose: (letter: Letter) => {
            if (!study.answerMockExam(number, letter)) return finishIfOver();
            renderBody();
            renderNavigator();
          },
        }),
      ),
    );
  };
  renderBody();
  renderNavigator();

  const submit = () => {
    const answered = Object.keys(study.mockExam()?.answers ?? {}).length;
    const open = count - answered;
    if (open > 0 && !confirm(`${open} Fragen sind noch unbeantwortet. Trotzdem abgeben?`)) return;
    const result = study.submitMockExam();
    navigate(resultHref(result.startedAt));
  };

  return {
    title: "Prüfung",
    content: h(
      "div",
      { class: "stack" },
      h("div", { class: "exam-bar" }, timer, h("button", { type: "button", class: "button", onclick: submit }, "Abgeben")),
      body,
      h(
        "nav",
        { class: "row" },
        current > 1 ? link(`#/pruefung/${current - 1}`, "← Zurück") : h("span"),
        current < count ? link(`#/pruefung/${current + 1}`, "Weiter →", "button primary") : h("span"),
      ),
      navigator,
    ),
    dispose: () => window.clearInterval(interval),
  };
}

export function examResultScreen(ctx: Context, startedAt: number): Screen {
  const { study } = ctx;
  const result = study.mockExamResults().find((r) => r.startedAt === startedAt);
  if (!result) return notFound();
  return {
    title: "Prüfungsergebnis",
    content: h(
      "div",
      { class: "stack" },
      h(
        "section",
        { class: `card center result ${result.passed ? "right" : "wrong"}` },
        h("p", { class: "score" }, `${result.score} von 33`),
        h("p", { class: "verdict" }, result.passed ? "Bestanden" : `Nicht bestanden (ab ${PASS_MARK} richtig)`),
        result.timedOut ? h("p", { class: "muted" }, "Die Zeit ist abgelaufen.") : null,
        h("p", { class: "muted small" }, dateFormat.format(result.finishedAt)),
      ),
      ...result.questions.map((number, i) => {
        const question = study.question(number);
        const chosen = result.answers[number];
        const { terms, explanation, highlightNegation } = annotationsFor(ctx, number);
        return h(
          "section",
          { class: "card" },
          h(
            "header",
            { class: "card-header" },
            h(
              "span",
              { class: "muted" },
              `${i + 1}. ${questionLabel(question)} · `,
              h(
                "strong",
                { class: chosen === question.correct ? "right" : "wrong" },
                chosen ? (chosen === question.correct ? "richtig" : "falsch") : "nicht beantwortet",
              ),
            ),
            starButton(study, number),
          ),
          questionBody({ question, chosen, reveal: true, terms, highlightNegation }),
          explanationCard(explanation),
        );
      }),
      link("#/", "Zur Startseite"),
    ),
  };
}

// --- settings ---

const DISPLAY_OPTIONS: [keyof DisplaySettings, string, string][] = [
  ["terms", "Begriffe erklären", "Schwierige Wörter in Fragen und Antworten markieren; antippen zeigt die Erklärung."],
  ["explanations", "Erklärungen zeigen", "Nach dem Antworten erklären, warum die Antwort richtig ist."],
  ["negation", "Verneinungen hervorheben", "„kein“, „verbieten“ und „nicht“ in Fragen rot zeigen."],
];

function displaySettings({ display, saveDisplay }: Context): HTMLElement {
  return h(
    "section",
    { class: "card stack" },
    h("h2", {}, "Anzeige"),
    DISPLAY_OPTIONS.map(([key, label, hint]) =>
      h(
        "label",
        { class: "toggle" },
        h("input", {
          type: "checkbox",
          checked: display[key],
          onchange: (event: Event) => {
            display[key] = (event.target as HTMLInputElement).checked;
            saveDisplay();
          },
        }),
        h("span", {}, h("span", {}, label), h("span", { class: "muted small" }, hint)),
      ),
    ),
    h("p", { class: "muted small" }, "Gilt überall außer während einer Prüfung: Dort wird nichts davon gezeigt."),
  );
}

export function settingsScreen(ctx: Context): Screen {
  const { study, navigate } = ctx;
  const message = h("p", { class: "muted", role: "status" });
  const stateSelect = h(
    "select",
    {
      onchange: (event: Event) => {
        study.setHomeState((event.target as HTMLSelectElement).value as StateCode);
        message.textContent = "Bundesland geändert.";
        message.className = "muted";
      },
    },
    (Object.entries(STATES) as [StateCode, string][]).map(([code, name]) =>
      h("option", { value: code, selected: code === study.homeState }, name),
    ),
  );
  const fileInput = h("input", {
    type: "file",
    accept: "application/json,.json",
    hidden: true,
    onchange: async (event: Event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const result = study.importProgress(await file.text());
      if (result.ok) stateSelect.value = study.homeState; // the import may bring another Bundesland
      message.textContent = result.ok ? "Fortschritt importiert." : result.error;
      message.className = result.ok ? "feedback right" : "feedback wrong";
    },
  });

  const exportProgress = () => {
    const blob = new Blob([study.exportProgress()], { type: "application/json" });
    const a = h("a", {
      href: URL.createObjectURL(blob),
      download: `lid-fortschritt-${new Date().toISOString().slice(0, 10)}.json`,
    });
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const reset = () => {
    if (!confirm("Alle Antworten und Prüfungsergebnisse löschen? Markierungen und Bundesland bleiben erhalten.")) return;
    study.reset();
    navigate("#/");
  };

  return {
    title: "Einstellungen",
    content: h(
      "div",
      { class: "stack" },
      h(
        "section",
        { class: "card stack" },
        h("label", {}, h("h2", {}, "Bundesland"), stateSelect),
      ),
      displaySettings(ctx),
      h(
        "section",
        { class: "card stack" },
        h("h2", {}, "Fortschritt"),
        h("p", { class: "muted small" }, "Dein Fortschritt wird nur in diesem Browser gespeichert. Exportiere ihn, um ihn zu sichern oder auf ein anderes Gerät zu übertragen."),
        h("button", { type: "button", class: "button", onclick: exportProgress }, "Exportieren"),
        h("button", { type: "button", class: "button", onclick: () => fileInput.click() }, "Importieren"),
        fileInput,
        h("button", { type: "button", class: "button danger", onclick: reset }, "Fortschritt zurücksetzen"),
        message,
      ),
      h(
        "section",
        { class: "muted small" },
        h("h2", {}, "Quellen"),
        h(
          "p",
          {},
          "Fragen, Abbildungen und Bildnachweise: Gesamtfragenkatalog zum Test „Leben in Deutschland“ des Bundesamts für Migration und Flüchtlinge (BAMF), Stand 07.05.2025. ",
          "Richtige Antworten abgeglichen mit dem Datensatz von ",
          h("a", { href: "https://github.com/leben-in-deutschland/leben-in-deutschland-app" }, "leben-in-deutschland-app"),
          ". Ohne Gewähr.",
        ),
      ),
    ),
  };
}

export function notFound(): Screen {
  return { title: "Nicht gefunden", content: h("p", { class: "card" }, "Diese Seite gibt es nicht. ", link("#/", "Zur Startseite", "")) };
}
