import assert from "node:assert/strict";
import test from "node:test";
import {
  applyFormatAction,
  canApplyLink,
  defaultLinkUrl,
  formatShortcut,
  historyShortcut,
  numberLines,
  wrapLink,
  type KeyChord,
} from "./md-format.ts";

function chord(partial: Partial<KeyChord> & { code: string }): KeyChord {
  return {
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...partial,
  };
}

test("wrapLink wraps selected text", () => {
  const next = wrapLink("смотрите сюда сейчас", 9, 13, "https://example.com");
  assert.equal(next.text, "смотрите [сюда](https://example.com) сейчас");
  assert.equal(next.start, 10);
  assert.equal(next.end, 14);
});

test("wrapLink inserts a placeholder when nothing is selected", () => {
  const next = wrapLink("абзац", 5, 5, "https://hubris.pw");
  assert.equal(next.text, "абзац[ссылка](https://hubris.pw)");
});

test("empty or unfinished URL must not be applied", () => {
  assert.equal(canApplyLink(""), false);
  assert.equal(canApplyLink("   "), false);
  assert.equal(canApplyLink("https://"), false);
  assert.equal(canApplyLink("https://example.com"), true);
  assert.equal(canApplyLink("/n/42"), true);
});

test("numberLines counts selected lines and skips blanks", () => {
  const next = numberLines("до\nраз\n\nдва\nпосле", 3, 10);
  assert.equal(next.text, "до\n1. раз\n\n2. два\nпосле");
});

test("numberLines replaces another block mark and keeps surrounding text", () => {
  const next = numberLines("абзац\n- был\n> цитата\nхвост", 6, 20);
  assert.equal(next.text, "абзац\n1. был\n2. цитата\nхвост");
  assert.equal(next.start, 6);
  assert.equal(next.end, 22);
});

test("numberLines clears a numbered fragment on the second press", () => {
  const numbered = numberLines("раз\nдва\nтри", 0, 11);
  assert.equal(numbered.text, "1. раз\n2. два\n3. три");
  const plain = numberLines(numbered.text, numbered.start, numbered.end);
  assert.equal(plain.text, "раз\nдва\nтри");
});

test("defaultLinkUrl reuses a selected address", () => {
  assert.equal(defaultLinkUrl("https://hubris.pw/docs"), "https://hubris.pw/docs");
  assert.equal(defaultLinkUrl("просто текст"), "https://");
});

test("Alt+1..4 set headings, Alt+0 clears to a paragraph", () => {
  assert.deepEqual(formatShortcut(chord({ code: "Digit1", altKey: true })), { op: "heading", level: 1 });
  assert.deepEqual(formatShortcut(chord({ code: "Numpad2", altKey: true })), { op: "heading", level: 2 });
  assert.deepEqual(formatShortcut(chord({ code: "Digit3", altKey: true })), { op: "heading", level: 3 });
  assert.deepEqual(formatShortcut(chord({ code: "Digit4", altKey: true })), { op: "heading", level: 4 });
  assert.deepEqual(formatShortcut(chord({ code: "Digit0", altKey: true })), { op: "heading", level: 0 });
});

test("Ctrl+B / Ctrl+I / Ctrl+K match the toolbar, independent of layout letter", () => {
  assert.deepEqual(formatShortcut(chord({ code: "KeyB", ctrlKey: true })), { op: "wrap", mark: "**" });
  assert.deepEqual(formatShortcut(chord({ code: "KeyI", metaKey: true })), { op: "wrap", mark: "*" });
  assert.deepEqual(formatShortcut(chord({ code: "KeyK", ctrlKey: true })), { op: "link" });
});

test("Ctrl+Shift chords cover lists, quote, strike, fence, rule", () => {
  assert.deepEqual(formatShortcut(chord({ code: "KeyX", ctrlKey: true, shiftKey: true })), {
    op: "wrap",
    mark: "~~",
  });
  assert.deepEqual(formatShortcut(chord({ code: "Digit8", ctrlKey: true, shiftKey: true })), {
    op: "prefix",
    prefix: "- ",
  });
  assert.deepEqual(formatShortcut(chord({ code: "Digit7", ctrlKey: true, shiftKey: true })), { op: "number" });
  assert.deepEqual(formatShortcut(chord({ code: "Digit9", ctrlKey: true, shiftKey: true })), {
    op: "prefix",
    prefix: "- [ ] ",
  });
  assert.deepEqual(formatShortcut(chord({ code: "KeyQ", ctrlKey: true, shiftKey: true })), {
    op: "prefix",
    prefix: "> ",
  });
  assert.deepEqual(formatShortcut(chord({ code: "KeyC", ctrlKey: true, shiftKey: true })), { op: "fence" });
  assert.deepEqual(formatShortcut(chord({ code: "Minus", ctrlKey: true, shiftKey: true })), { op: "hr" });
});

test("Ctrl+E and Ctrl+` wrap inline code", () => {
  assert.deepEqual(formatShortcut(chord({ code: "KeyE", ctrlKey: true })), { op: "wrap", mark: "`" });
  assert.deepEqual(formatShortcut(chord({ code: "Backquote", ctrlKey: true })), { op: "wrap", mark: "`" });
});

test("Ctrl+Z undoes, Ctrl+Y and Ctrl+Shift+Z redo", () => {
  assert.equal(historyShortcut(chord({ code: "KeyZ", ctrlKey: true })), "undo");
  assert.equal(historyShortcut(chord({ code: "KeyY", ctrlKey: true })), "redo");
  assert.equal(historyShortcut(chord({ code: "KeyZ", ctrlKey: true, shiftKey: true })), "redo");
  assert.equal(historyShortcut(chord({ code: "KeyZ" })), null);
  assert.equal(formatShortcut(chord({ code: "KeyZ", ctrlKey: true })), null);
});

test("plain typing and composing are ignored", () => {
  assert.equal(formatShortcut(chord({ code: "KeyB" })), null);
  assert.equal(formatShortcut(chord({ code: "Digit1" })), null);
  assert.equal(formatShortcut(chord({ code: "KeyB", ctrlKey: true, isComposing: true })), null);
  assert.equal(formatShortcut(chord({ code: "KeyB", ctrlKey: true, altKey: true })), null);
});

test("applyFormatAction turns Alt+1 into a heading", () => {
  const action = formatShortcut(chord({ code: "Digit1", altKey: true }));
  assert.ok(action);
  const next = applyFormatAction("абзац", 0, 5, action);
  assert.notEqual(next, "link");
  if (next !== "link") assert.equal(next.text, "# абзац");
});

test("applyFormatAction Alt+4 is a fourth-level heading", () => {
  const next = applyFormatAction("абзац", 0, 5, { op: "heading", level: 4 });
  assert.notEqual(next, "link");
  if (next !== "link") assert.equal(next.text, "#### абзац");
});

test("applyFormatAction Ctrl+B wraps the selection", () => {
  const action = formatShortcut(chord({ code: "KeyB", ctrlKey: true }));
  assert.ok(action);
  const next = applyFormatAction("раз два", 4, 7, action);
  assert.notEqual(next, "link");
  if (next !== "link") assert.equal(next.text, "раз **два**");
});
