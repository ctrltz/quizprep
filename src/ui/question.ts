import type { TermInQuestion } from "../engine/annotations";
import type { Study } from "../engine/study";
import { LETTERS, type Letter, type Question } from "../engine/types";
import { explanationCard, withTerms } from "./annotations";
import { asset, fill, h } from "./dom";

export function questionLabel(question: Question): string {
  return question.kind === "state" ? `Landesfrage ${question.number}` : `Frage ${question.number}`;
}

export function starButton(study: Study, number: string, emphasised = false): HTMLButtonElement {
  const button = h("button", { type: "button", class: "star" });
  const render = () => {
    const starred = study.isStarred(number);
    button.textContent = starred ? "★ Markiert" : "☆ Markieren";
    button.setAttribute("aria-pressed", String(starred));
    button.classList.toggle("emphasised", emphasised && !starred);
  };
  button.addEventListener("click", () => {
    if (study.isStarred(number)) study.unstar(number);
    else study.star(number);
    render();
  });
  render();
  return button;
}

interface OptionsConfig {
  question: Question;
  chosen?: Letter;
  /** Show which option is correct (after answering, or in a review). */
  reveal: boolean;
  onChoose?: (letter: Letter) => void;
  /** Terms to mark in the prompt and options (none during a mock exam). */
  terms?: TermInQuestion[];
  /** Mark negating words ("kein", "verbieten", "nicht") in the prompt; off during a mock exam. */
  highlightNegation?: boolean;
}

/** The prompt, its image and the four options. */
export function questionBody({ question, chosen, reveal, onChoose, terms = [], highlightNegation = true }: OptionsConfig): HTMLElement {
  const pictures = question.options.some((o) => o.image);
  const options = h(
    "div",
    { class: pictures ? "options pictures" : "options", role: "group", "aria-label": "Antworten" },
    question.options.map((option, i) => {
      const letter = LETTERS[i];
      const classes = ["option"];
      if (chosen === letter) classes.push("chosen");
      if (reveal && letter === question.correct) classes.push("correct");
      if (reveal && chosen === letter && letter !== question.correct) classes.push("wrong");
      return h(
        "button",
        {
          type: "button",
          class: classes.join(" "),
          // aria-disabled rather than disabled: a disabled button swallows taps on the terms inside it
          "aria-disabled": onChoose ? undefined : "true",
          tabindex: onChoose ? undefined : -1,
          "aria-pressed": chosen === letter ? "true" : "false",
          // the terms inside are buttons of their own, which would otherwise leave the option unnamed
          "aria-label": option.text,
          onclick: onChoose ? () => onChoose(letter) : undefined,
        },
        option.image ? h("img", { src: asset(option.image), alt: option.text, loading: "lazy" }) : null,
        h("span", { class: "option-text" }, withTerms(option.text, terms)),
      );
    }),
  );
  return h(
    "div",
    { class: "question-body" },
    h("p", { class: "prompt" }, withTerms(question.prompt, terms, { negation: highlightNegation })),
    question.image
      ? h(
          "figure",
          {},
          h("img", { src: asset(question.image.src), alt: "Abbildung zur Frage", loading: "lazy" }),
          question.image.credit ? h("figcaption", {}, question.image.credit) : null,
        )
      : null,
    options,
  );
}

/**
 * A question to answer with immediate feedback: one tap locks the answer.
 * Used by practice, starred practice and browse.
 */
export function answerableQuestion(
  study: Study,
  question: Question,
  { record = true, chosen: alreadyChosen, onAnswer, onNext, terms, explanation, highlightNegation }: {
    record?: boolean;
    /** An answer given earlier: the question opens answered and locked. */
    chosen?: Letter;
    onAnswer?: (letter: Letter) => void;
    onNext?: () => void;
    terms?: TermInQuestion[];
    /** Shown once the question is answered. */
    explanation?: string;
    highlightNegation?: boolean;
  },
): HTMLElement {
  const root = h("section", { class: "card" });
  const render = (chosen?: Letter) => {
    const answered = chosen !== undefined;
    const isCorrect = answered && chosen === question.correct;
    const status = study.learnedStatus(question.number);
    fill(root, 
      h(
        "header",
        { class: "card-header" },
        h("span", { class: "muted" }, `${questionLabel(question)} · ${question.category}`),
        starButton(study, question.number, answered && !isCorrect),
      ),
      questionBody({
        question,
        chosen,
        reveal: answered,
        terms,
        highlightNegation,
        onChoose: answered
          ? undefined
          : (letter) => {
              study.answer(question.number, letter, { record });
              onAnswer?.(letter);
              render(letter);
            },
      }),
      answered
        ? h(
            "footer",
            { class: "card-footer" },
            h("p", { class: isCorrect ? "feedback right" : "feedback wrong", role: "status" }, isCorrect ? "Richtig!" : "Leider falsch."),
            h(
              "p",
              { class: "muted" },
              status.learned ? "Gelernt ✓" : `${status.correct} von ${status.required} richtigen Antworten bis „gelernt“`,
            ),
            explanationCard(explanation),
            onNext ? h("button", { type: "button", class: "button primary", onclick: onNext }, "Weiter") : null,
          )
        : null,
    );
    if (answered) root.querySelector<HTMLButtonElement>(".card-footer .primary")?.focus({ preventScroll: true });
  };
  render(alreadyChosen);
  return root;
}
