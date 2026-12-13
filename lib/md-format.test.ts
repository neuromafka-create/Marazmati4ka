import assert from "node:assert/strict";
import test from "node:test";
import { canApplyLink, defaultLinkUrl, numberLines, wrapLink } from "./md-format.ts";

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
