"use client";

import { forwardRef, useImperativeHandle, useRef, useState, type RefObject } from "react";
import {
  applyFormatAction,
  canApplyLink,
  defaultLinkUrl,
  formatShortcut,
  insertHr,
  numberLines,
  prefixLines,
  setHeading,
  wrapFence,
  wrapInline,
  wrapLink,
  type Edit,
  type KeyChord,
} from "@/lib/md-format";

export type EditorToolbarHandle = {
  startLink: () => void;
  onFormatKey: (e: KeyChord) => boolean;
};

export const EditorToolbar = forwardRef<
  EditorToolbarHandle,
  {
    value: string;
    textareaRef: RefObject<HTMLTextAreaElement | null>;
    onApply: (next: Edit) => void;
  }
>(function EditorToolbar({ value, textareaRef, onApply }, ref) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("https://");
  const rangeRef = useRef({ from: 0, to: 0 });
  const urlRef = useRef<HTMLInputElement>(null);

  function run(fn: (text: string, from: number, to: number) => Edit) {
    const el = textareaRef.current;
    const from = el?.selectionStart ?? value.length;
    const to = el?.selectionEnd ?? value.length;
    onApply(fn(value, from, to));
  }

  function startLink() {
    const el = textareaRef.current;
    const from = el?.selectionStart ?? value.length;
    const to = el?.selectionEnd ?? value.length;
    rangeRef.current = { from, to };
    setLinkUrl(defaultLinkUrl(value.slice(from, to)));
    setLinkOpen(true);
    requestAnimationFrame(() => {
      urlRef.current?.focus();
      urlRef.current?.select();
    });
  }

  function applyLink() {
    if (!canApplyLink(linkUrl)) return;
    const { from, to } = rangeRef.current;
    onApply(wrapLink(value, from, to, linkUrl));
    setLinkOpen(false);
  }

  function cancelLink() {
    setLinkOpen(false);
    textareaRef.current?.focus();
  }

  function onFormatKey(e: KeyChord) {
    const action = formatShortcut(e);
    if (!action) return false;
    const el = textareaRef.current;
    const from = el?.selectionStart ?? value.length;
    const to = el?.selectionEnd ?? value.length;
    const next = applyFormatAction(value, from, to, action);
    if (next === "link") {
      startLink();
      return true;
    }
    onApply(next);
    return true;
  }

  useImperativeHandle(ref, () => ({ startLink, onFormatKey }));

  function holdSelection(e: React.MouseEvent) {
    e.preventDefault();
  }

  return (
    <div className="fmt-bar" role="toolbar" aria-label="Форматирование">
      <div className="fmt-group" aria-label="Инлайн">
        <span className="fmt-label">Инлайн</span>
        <button type="button" className="fmt-btn" title="Жирный (Ctrl+B)" aria-label="Жирный" onMouseDown={holdSelection} onClick={() => run((t, a, b) => wrapInline(t, a, b, "**"))}>
          <b>Ж</b>
        </button>
        <button type="button" className="fmt-btn" title="Курсив (Ctrl+I)" aria-label="Курсив" onMouseDown={holdSelection} onClick={() => run((t, a, b) => wrapInline(t, a, b, "*"))}>
          <i>К</i>
        </button>
        <button type="button" className="fmt-btn" title="Зачёркнутый (Ctrl+Shift+X)" aria-label="Зачёркнутый" onMouseDown={holdSelection} onClick={() => run((t, a, b) => wrapInline(t, a, b, "~~"))}>
          <s>З</s>
        </button>
        <button type="button" className="fmt-btn fmt-mono" title="Код в строке (Ctrl+E)" aria-label="Код в строке" onMouseDown={holdSelection} onClick={() => run((t, a, b) => wrapInline(t, a, b, "`"))}>
          {"</>"}
        </button>
        <button type="button" className="fmt-btn" title="Ссылка (Ctrl+K)" aria-label="Ссылка" onMouseDown={holdSelection} onClick={startLink}>
          Ссылка
        </button>
      </div>
      <div className="fmt-group" aria-label="Блок">
        <span className="fmt-label">Блок</span>
        <button type="button" className="fmt-btn" title="Обычный абзац (Alt+0)" aria-label="Абзац" onMouseDown={holdSelection} onClick={() => run((t, a, b) => setHeading(t, a, b, 0))}>
          P
        </button>
        <button type="button" className="fmt-btn" title="Заголовок 1 (Alt+1)" aria-label="Заголовок 1" onMouseDown={holdSelection} onClick={() => run((t, a, b) => setHeading(t, a, b, 1))}>
          H1
        </button>
        <button type="button" className="fmt-btn" title="Заголовок 2 (Alt+2)" aria-label="Заголовок 2" onMouseDown={holdSelection} onClick={() => run((t, a, b) => setHeading(t, a, b, 2))}>
          H2
        </button>
        <button type="button" className="fmt-btn" title="Заголовок 3 (Alt+3)" aria-label="Заголовок 3" onMouseDown={holdSelection} onClick={() => run((t, a, b) => setHeading(t, a, b, 3))}>
          H3
        </button>
        <button type="button" className="fmt-btn" title="Заголовок 4 (Alt+4)" aria-label="Заголовок 4" onMouseDown={holdSelection} onClick={() => run((t, a, b) => setHeading(t, a, b, 4))}>
          H4
        </button>
        <button type="button" className="fmt-btn" title="Маркированный список (Ctrl+Shift+8)" aria-label="Маркированный список" onMouseDown={holdSelection} onClick={() => run((t, a, b) => prefixLines(t, a, b, "- "))}>
          •
        </button>
        <button type="button" className="fmt-btn" title="Нумерованный список (Ctrl+Shift+7)" aria-label="Нумерованный список" onMouseDown={holdSelection} onClick={() => run((t, a, b) => numberLines(t, a, b))}>
          1.
        </button>
        <button type="button" className="fmt-btn" title="Чек-лист (Ctrl+Shift+9)" aria-label="Чек-лист" onMouseDown={holdSelection} onClick={() => run((t, a, b) => prefixLines(t, a, b, "- [ ] "))}>
          ☐
        </button>
        <button type="button" className="fmt-btn" title="Цитата (Ctrl+Shift+Q)" aria-label="Цитата" onMouseDown={holdSelection} onClick={() => run((t, a, b) => prefixLines(t, a, b, "> "))}>
          «»
        </button>
        <button type="button" className="fmt-btn fmt-mono" title="Блок кода (Ctrl+Shift+C)" aria-label="Блок кода" onMouseDown={holdSelection} onClick={() => run((t, a, b) => wrapFence(t, a, b, "text"))}>
          {`{ }`}
        </button>
        <button type="button" className="fmt-btn" title="Разделитель (Ctrl+Shift+-)" aria-label="Разделитель" onMouseDown={holdSelection} onClick={() => run((t, a) => insertHr(t, a))}>
          ―
        </button>
      </div>
      {linkOpen ? (
        <form
          className="fmt-link"
          onSubmit={(e) => {
            e.preventDefault();
            applyLink();
          }}
        >
          <label className="fmt-link-field">
            Адрес ссылки
            <input
              ref={urlRef}
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  cancelLink();
                }
              }}
              placeholder="https://"
              spellCheck={false}
              autoComplete="off"
            />
          </label>
          <button type="submit" className="fmt-btn">
            Вставить
          </button>
          <button type="button" className="fmt-btn" onClick={cancelLink}>
            Отмена
          </button>
        </form>
      ) : null}
    </div>
  );
});
