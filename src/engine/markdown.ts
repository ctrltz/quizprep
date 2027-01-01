/**
 * The small Markdown subset allowed in explanations and term definitions. Blocks are separated by
 * blank lines: a paragraph, a list (every line starts with "- "), a quote (every line starts with
 * ">") or an image on its own (`![alt](images/…)`, only the site's own images). Inside a block:
 * **bold**, *italics* and [links](https://…); wrapped lines are joined, except after a trailing "\",
 * which breaks the line. Anything else is plain text.
 */
export type Inline =
  | { type: "text"; text: string }
  | { type: "strong"; text: string }
  | { type: "em"; text: string }
  | { type: "link"; text: string; href: string }
  | { type: "break" };

export type Block =
  | { type: "paragraph"; inlines: Inline[] }
  | { type: "list"; items: Inline[][] }
  | { type: "quote"; inlines: Inline[] }
  | { type: "image"; alt: string; src: string };

// `(?<!!)`: image syntax is never a link, even where it isn't a valid image
const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|(?<!!)\[([^\]]+)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)\)/g;
const IMAGE = /^!\[([^\]]*)\]\((images\/[\w-]+(?:\.[\w-]+)*)\)$/;

/** Joins a block's lines: with a space, or with a line break after a trailing backslash. */
function joinLines(lines: string[]): Inline[] {
  const result: Inline[] = [];
  let text = "";
  for (const line of lines) {
    const hardBreak = line.endsWith("\\");
    text += (text ? " " : "") + (hardBreak ? line.slice(0, -1).trimEnd() : line);
    if (hardBreak) {
      result.push(...parseInline(text), { type: "break" });
      text = "";
    }
  }
  return [...result, ...parseInline(text)];
}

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

function parseBlock(lines: string[]): Block {
  if (lines.every((line) => line.startsWith("- "))) {
    return { type: "list", items: lines.map((line) => parseInline(line.slice(2).trim())) };
  }
  if (lines.every((line) => line.startsWith(">"))) {
    return { type: "quote", inlines: joinLines(lines.map((line) => line.slice(1).trim()).filter(Boolean)) };
  }
  const text = lines.join(" ");
  const image = IMAGE.exec(text);
  if (image) return { type: "image", alt: image[1], src: image[2] };
  return { type: "paragraph", inlines: joinLines(lines) };
}

export function parseMarkdown(source: string): Block[] {
  return source
    .split(/\n\s*\n/)
    .map((block) => block.split("\n").map((line) => line.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0)
    .map(parseBlock);
}
