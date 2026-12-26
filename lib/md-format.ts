export type Edit = { text: string; start: number; end: number };

const BLOCK_PREFIX = /^(?:#{1,6}\s+|>\s+|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+\.\s+)/;

function lineBounds(text: string, from: number, to: number) {
  const start = text.lastIndexOf("\n", Math.max(0, from - 1)) + 1;
  const nl = text.indexOf("\n", to);
  const end = nl === -1 ? text.length : nl;
  return { start, end };
}

function stripBlock(line: string) {
  return line.replace(BLOCK_PREFIX, "");
}

function isWrapped(selected: string, left: string, right: string) {
  if (selected.length < left.length + right.length) return false;
  if (!selected.startsWith(left) || !selected.endsWith(right)) return false;
  // "*" must not unwrap "**жирный**"
  if (left === "*" && selected.startsWith("**") && selected.endsWith("**")) return false;
  return true;
}

function isSurrounded(text: string, start: number, end: number, left: string, right: string) {
  if (text.slice(start - left.length, start) !== left) return false;
  if (text.slice(end, end + right.length) !== right) return false;
  if (left === "*" && text.slice(start - 2, start) === "**" && text.slice(end, end + 2) === "**") return false;
  return true;
}

export function wrapInline(text: string, from: number, to: number, left: string, right = left): Edit {
  const start = from;
  const end = to;
  if (start === end) {
    const insert = `${left}текст${right}`;
    return {
      text: text.slice(0, start) + insert + text.slice(end),
      start: start + left.length,
      end: start + left.length + "текст".length,
    };
  }
  const selected = text.slice(start, end);
  if (isWrapped(selected, left, right)) {
    const inner = selected.slice(left.length, selected.length - right.length);
    return { text: text.slice(0, start) + inner + text.slice(end), start, end: start + inner.length };
  }
  if (isSurrounded(text, start, end, left, right)) {
    return {
      text: text.slice(0, start - left.length) + selected + text.slice(end + right.length),
      start: start - left.length,
      end: end - left.length,
    };
  }
  return {
    text: text.slice(0, start) + left + selected + right + text.slice(end),
    start: start + left.length,
    end: end + left.length,
  };
}

export function prefixLines(text: string, from: number, to: number, prefix: string): Edit {
  const { start, end } = lineBounds(text, from, to);
  const block = text.slice(start, end);
  const lines = block.split("\n");
  const allOn = lines.every((line) => !line.trim() || line.startsWith(prefix));
  const next = lines
    .map((line) => {
      if (!line.trim()) return line;
      if (allOn) return stripBlock(line);
      return prefix + stripBlock(line);
    })
    .join("\n");
  return { text: text.slice(0, start) + next + text.slice(end), start, end: start + next.length };
}

const NUMBERED_ITEM = /^\d+\.\s+/;

export function numberLines(text: string, from: number, to: number): Edit {
  const { start, end } = lineBounds(text, from, to);
  const lines = text.slice(start, end).split("\n");
  const allOn = lines.every((line) => !line.trim() || NUMBERED_ITEM.test(line));
  let n = 0;
  const next = lines
    .map((line) => {
      if (!line.trim()) return line;
      const body = stripBlock(line);
      if (allOn) return body;
      n += 1;
      return `${n}. ${body}`;
    })
    .join("\n");
  return { text: text.slice(0, start) + next + text.slice(end), start, end: start + next.length };
}

export function setHeading(text: string, from: number, to: number, level: 0 | 1 | 2 | 3 | 4): Edit {
  const { start, end } = lineBounds(text, from, to);
  const block = text.slice(start, end);
  const lines = block.split("\n");
  const mark = level === 0 ? "" : "#".repeat(level) + " ";
  const next = lines
    .map((line) => {
      if (!line.trim()) return line;
      return mark + stripBlock(line);
    })
    .join("\n");
  return { text: text.slice(0, start) + next + text.slice(end), start, end: start + next.length };
}

export function wrapFence(text: string, from: number, to: number, lang = "text"): Edit {
  let start = from;
  let end = to;
  if (start === end) {
    const { start: ls, end: le } = lineBounds(text, from, to);
    start = ls;
    end = le;
  }
  const selected = text.slice(start, end) || "код";
  const fenced = selected.startsWith("```") && selected.trim().endsWith("```");
  if (fenced) {
    const inner = selected.replace(/^```[^\n]*\n?/, "").replace(/\n?```\s*$/, "");
    return { text: text.slice(0, start) + inner + text.slice(end), start, end: start + inner.length };
  }
  const block = `\`\`\`${lang}\n${selected}\n\`\`\``;
  return { text: text.slice(0, start) + block + text.slice(end), start: start + 4 + lang.length, end: start + 4 + lang.length + selected.length };
}

export function insertHr(text: string, from: number): Edit {
  const { end } = lineBounds(text, from, from);
  const insert = `${end === text.length || text[end] === "\n" ? "\n" : "\n"}---\n`;
  const at = end;
  return { text: text.slice(0, at) + insert + text.slice(at), start: at + insert.length, end: at + insert.length };
}

export function defaultLinkUrl(selected: string) {
  const t = selected.trim();
  if (/^https?:\/\/\S+$/i.test(t)) return t;
  return "https://";
}

export function canApplyLink(url: string) {
  const href = url.trim();
  return Boolean(href) && href !== "https://";
}

export function wrapLink(text: string, from: number, to: number, url: string): Edit {
  const href = url.trim();
  const selected = text.slice(from, to) || "ссылка";
  const md = `[${selected}](${href})`;
  return {
    text: text.slice(0, from) + md + text.slice(to),
    start: from + 1,
    end: from + 1 + selected.length,
  };
}

export type FormatAction =
  | { op: "wrap"; mark: string }
  | { op: "heading"; level: 0 | 1 | 2 | 3 | 4 }
  | { op: "prefix"; prefix: string }
  | { op: "number" }
  | { op: "fence" }
  | { op: "hr" }
  | { op: "link" };

export type KeyChord = {
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean;
};

function digit(code: string, n: number) {
  return code === `Digit${n}` || code === `Numpad${n}`;
}

export function formatShortcut(e: KeyChord): FormatAction | null {
  if (e.isComposing) return null;
  const ctrl = e.ctrlKey || e.metaKey;
  const { altKey: alt, shiftKey: shift, code } = e;

  if (alt && !ctrl && !shift) {
    if (digit(code, 0)) return { op: "heading", level: 0 };
    if (digit(code, 1)) return { op: "heading", level: 1 };
    if (digit(code, 2)) return { op: "heading", level: 2 };
    if (digit(code, 3)) return { op: "heading", level: 3 };
    if (digit(code, 4)) return { op: "heading", level: 4 };
    return null;
  }

  if (!ctrl || alt) return null;

  if (!shift) {
    if (code === "KeyB") return { op: "wrap", mark: "**" };
    if (code === "KeyI") return { op: "wrap", mark: "*" };
    if (code === "KeyK") return { op: "link" };
    if (code === "KeyE" || code === "Backquote") return { op: "wrap", mark: "`" };
    return null;
  }

  if (code === "KeyX") return { op: "wrap", mark: "~~" };
  if (digit(code, 8)) return { op: "prefix", prefix: "- " };
  if (digit(code, 7)) return { op: "number" };
  if (digit(code, 9)) return { op: "prefix", prefix: "- [ ] " };
  if (code === "KeyQ") return { op: "prefix", prefix: "> " };
  if (code === "KeyC") return { op: "fence" };
  if (code === "Minus") return { op: "hr" };
  return null;
}

export type HistoryAction = "undo" | "redo";

export function historyShortcut(e: KeyChord): HistoryAction | null {
  if (e.isComposing) return null;
  const ctrl = e.ctrlKey || e.metaKey;
  if (!ctrl || e.altKey) return null;
  if (e.code === "KeyZ" && !e.shiftKey) return "undo";
  if (e.code === "KeyY" && !e.shiftKey) return "redo";
  if (e.code === "KeyZ" && e.shiftKey) return "redo";
  return null;
}

export function applyFormatAction(text: string, from: number, to: number, action: FormatAction): Edit | "link" {
  if (action.op === "wrap") return wrapInline(text, from, to, action.mark);
  if (action.op === "heading") return setHeading(text, from, to, action.level);
  if (action.op === "prefix") return prefixLines(text, from, to, action.prefix);
  if (action.op === "number") return numberLines(text, from, to);
  if (action.op === "fence") return wrapFence(text, from, to, "text");
  if (action.op === "hr") return insertHr(text, from);
  return "link";
}
