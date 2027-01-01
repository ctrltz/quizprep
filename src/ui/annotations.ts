import { type Segment, type TermInQuestion, splitByNegation, splitByTerms } from "../engine/annotations";
import { type Inline, parseMarkdown } from "../engine/markdown";
import { asset, h } from "./dom";

function inlines(content: Inline[]): (string | HTMLElement)[] {
  return content.map((inline) => {
    switch (inline.type) {
      case "text":
        return inline.text;
      case "strong":
        return h("strong", {}, inline.text);
      case "em":
        return h("em", {}, inline.text);
      case "link":
        return h("a", { href: inline.href, target: "_blank", rel: "noopener noreferrer" }, inline.text);
      case "break":
        return h("br", {});
    }
  });
}

/** Renders the Markdown subset of explanations and definitions as DOM nodes (never as HTML). */
export function markdown(source: string): HTMLElement[] {
  return parseMarkdown(source).map((block) => {
    switch (block.type) {
      case "paragraph":
        return h("p", {}, inlines(block.inlines));
      case "list":
        return h("ul", {}, block.items.map((item) => h("li", {}, inlines(item))));
      case "quote":
        return h("blockquote", {}, h("p", {}, inlines(block.inlines)));
      case "image":
        return h("img", { src: asset(block.src), alt: block.alt, loading: "lazy" });
    }
  });
}

export function explanationCard(explanation: string | undefined): HTMLElement | null {
  if (explanation === undefined) return null;
  return h("section", { class: "explanation" }, h("h3", {}, "Erklärung"), ...markdown(explanation));
}

// --- term popover: one shared element, opened by tapping a term ---

let popover: HTMLElement | null = null;
let openTerm: HTMLElement | null = null;

function closePopover(): void {
  if (!popover || !openTerm) return;
  popover.hidden = true;
  openTerm.classList.remove("open");
  openTerm.setAttribute("aria-expanded", "false");
  openTerm = null;
}

function ensurePopover(): HTMLElement {
  if (popover) return popover;
  popover = h("div", { id: "term-popover", class: "term-popover", role: "dialog", hidden: true });
  document.body.append(popover);
  // tapping anywhere else, scrolling, resizing, Escape or leaving the screen closes it
  document.addEventListener("click", (event) => {
    const target = event.target as Node;
    if (!popover?.contains(target) && !openTerm?.contains(target)) closePopover();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closePopover();
  });
  window.addEventListener("scroll", closePopover, { passive: true });
  window.addEventListener("resize", closePopover);
  window.addEventListener("hashchange", closePopover);
  return popover;
}

function openPopover(el: HTMLElement, term: TermInQuestion): void {
  const box = ensurePopover();
  closePopover();
  box.replaceChildren(h("strong", { class: "term-title" }, term.term), ...markdown(term.definition));
  box.hidden = false;
  openTerm = el;
  el.classList.add("open");
  el.setAttribute("aria-expanded", "true");

  // below the term, kept inside the viewport (16px margin); above it when there's no room below
  const margin = 16;
  const rect = el.getBoundingClientRect();
  const width = Math.min(360, window.innerWidth - 2 * margin);
  box.style.width = `${width}px`;
  box.style.left = `${Math.min(Math.max(rect.left, margin), window.innerWidth - width - margin)}px`;
  const below = rect.bottom + 6;
  const fitsBelow = below + box.offsetHeight <= window.innerHeight - margin;
  box.style.top = `${fitsBelow ? below : Math.max(margin, rect.top - 6 - box.offsetHeight)}px`;
}

function termElement(text: string, term: TermInQuestion): HTMLElement {
  const el = h("span", {
    class: "term",
    role: "button",
    tabindex: 0,
    "aria-expanded": "false",
    "aria-controls": "term-popover",
    "aria-label": `${text}: Erklärung des Begriffs`,
  });
  el.textContent = text;
  const toggle = (event: Event) => {
    // terms sit inside option buttons: never let a tap on a term choose the option
    event.preventDefault();
    event.stopPropagation();
    if (openTerm === el) closePopover();
    else openPopover(el, term);
  };
  el.addEventListener("click", toggle);
  el.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") toggle(event);
  });
  return el;
}

/**
 * Question text with the question's terms marked; plain text when it has none.
 * With `negation`, the words that turn the question around ("kein", "nicht", …) stand out in red.
 */
export function withTerms(text: string, terms: TermInQuestion[], { negation = false } = {}): (string | HTMLElement)[] {
  const parts = negation ? splitByNegation(text) : [text];
  return parts.flatMap((part) =>
    typeof part !== "string"
      ? [h("span", { class: "negation" }, part.negation)]
      : splitByTerms(part, terms).map((segment: Segment) =>
          typeof segment === "string" ? segment : termElement(segment.text, segment.term),
        ),
  );
}
