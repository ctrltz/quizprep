/**
 * The small Markdown subset allowed in explanations and term definitions: paragraphs
 * (separated by blank lines), **bold**, *italics* and [links](https://…). Anything else is plain text.
 */
export type Inline =
  | { type: "text"; text: string }
  | { type: "strong"; text: string }
  | { type: "em"; text: string }
  | { type: "link"; text: string; href: string };

export type Paragraph = Inline[];

const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)\)/g;

function parseInline(text: string): Inline[] {
  const result: Inline[] = [];
  const pushText = (value: string) => {
    if (!value) return;
    const last = result.at(-1);
    if (last?.type === "text") last.text += value;
    else result.push({ type: "text", text: value });
  };
  let index = 0;
  for (const match of text.matchAll(INLINE)) {
    pushText(text.slice(index, match.index));
    if (match[1] !== undefined) result.push({ type: "strong", text: match[1] });
    else if (match[2] !== undefined) result.push({ type: "em", text: match[2] });
    else result.push({ type: "link", text: match[3], href: match[4] });
    index = match.index + match[0].length;
  }
  pushText(text.slice(index));
  return result;
}

export function parseMarkdown(source: string): Paragraph[] {
  return source
    .split(/\n\s*\n/)
    .map((block) => block.split("\n").map((line) => line.trim()).filter(Boolean).join(" "))
    .filter(Boolean)
    .map(parseInline);
}
