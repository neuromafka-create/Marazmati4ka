"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Taxon } from "@/lib/taxonomy";
import type { NoteFile } from "@/lib/notes";
import type { Edit } from "@/lib/md-format";
import { historyShortcut } from "@/lib/md-format";
import { libraryReturnHref } from "@/lib/library-return";
import { EditorToolbar, type EditorToolbarHandle } from "./EditorToolbar";
import { LibraryLink } from "./LibraryLink";
import { IllustrateButton } from "./IllustrateButton";
import { Markdown } from "./Markdown";
import { useCopyMediaMenu } from "./CopyMediaMenu";
import { isDocFile, isVideoFile, NoteMedia } from "./NoteMedia";

type TextSnap = { text: string; start: number; end: number };

type Role = "cover" | "result" | "reference" | "inline" | "attachment";

function collectClipboardImages(e: ClipboardEvent) {
  const images: File[] = [];
  const seen = new Set<string>();
  const add = (f: File | null) => {
    if (!f) return;
    if (f.type.startsWith("video/") || f.type === "application/pdf") return;
    if (/\.(mp4|webm|mov|m4v|mkv|pdf)$/i.test(f.name)) return;
    const looksImage =
      f.type.startsWith("image/") ||
      !f.type ||
      /\.(png|jpe?g|gif|webp|bmp)$/i.test(f.name);
    if (!looksImage) return;
    const key = `${f.type}:${f.size}:${f.name || "image"}`;
    if (seen.has(key)) return;
    seen.add(key);
    images.push(f);
  };

  const items = e.clipboardData?.items;
  if (items?.length) {
    for (const item of items) {
      if (item.kind === "file") add(item.getAsFile());
    }
  }
  if (!images.length && e.clipboardData?.files) {
    for (const f of Array.from(e.clipboardData.files)) add(f);
  }

  if (images.length <= 1) return images;

  const fromExplorer = images.filter(
    (f) => f.name && !/^image\.(png|jpe?g|gif|bmp|webp)$/i.test(f.name)
  );
  if (fromExplorer.length) return images;

  const rank = (type: string) => {
    if (type === "image/png") return 0;
    if (type === "image/webp") return 1;
    if (type === "image/jpeg" || type === "image/jpg") return 2;
    if (type === "image/gif") return 3;
    return 9;
  };
  return [images.slice().sort((a, b) => rank(a.type) - rank(b.type) || b.size - a.size)[0]];
}

function collectClipboardVideos(e: ClipboardEvent) {
  const videos: File[] = [];
  const seen = new Set<string>();
  const add = (f: File | null) => {
    if (!f) return;
    const looksVideo = f.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(f.name);
    if (!looksVideo) return;
    const key = `${f.type}:${f.size}:${f.name || "video"}`;
    if (seen.has(key)) return;
    seen.add(key);
    videos.push(f);
  };
  const items = e.clipboardData?.items;
  if (items?.length) {
    for (const item of items) {
      if (item.kind === "file") add(item.getAsFile());
    }
  }
  if (!videos.length && e.clipboardData?.files) {
    for (const f of Array.from(e.clipboardData.files)) add(f);
  }
  return videos;
}

function collectClipboardPdfs(e: ClipboardEvent) {
  const docs: File[] = [];
  const seen = new Set<string>();
  const add = (f: File | null) => {
    if (!f) return;
    const looksPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
    if (!looksPdf) return;
    const key = `${f.type}:${f.size}:${f.name || "file.pdf"}`;
    if (seen.has(key)) return;
    seen.add(key);
    docs.push(f);
  };
  const items = e.clipboardData?.items;
  if (items?.length) {
    for (const item of items) {
      if (item.kind === "file") add(item.getAsFile());
    }
  }
  if (!docs.length && e.clipboardData?.files) {
    for (const f of Array.from(e.clipboardData.files)) add(f);
  }
  return docs;
}

function roleForVideo(role: Role): Role | null {
  if (role === "cover") return null;
  if (role === "inline") return "result";
  return role;
}

export function Editor({
  noteId,
  initial,
  files: initialFiles,
  types,
  domains,
  hasAiKey,
}: {
  noteId: number;
  initial: {
    title: string;
    type: string;
    domain: string;
    domains?: string[];
    body: string;
    source: string | null;
    draft: number;
  };
  files: NoteFile[];
  types: Taxon[];
  domains: Taxon[];
  hasAiKey: boolean;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [type, setType] = useState(initial.type);
  const [typeList, setTypeList] = useState(types);
  const [domainList, setDomainList] = useState(domains);
  const [addingKind, setAddingKind] = useState<null | "type" | "domain">(null);
  const [newTaxonLabel, setNewTaxonLabel] = useState("");
  const [taxonBusy, setTaxonBusy] = useState(false);
  const [selectedDomains, setSelectedDomains] = useState<string[]>(
    initial.domains?.length ? initial.domains : initial.domain ? [initial.domain] : []
  );
  const [source, setSource] = useState(initial.source || "");
  const [body, setBody] = useState(initial.body);
  const [files, setFiles] = useState(initialFiles);
  const [role, setRole] = useState<Role>(
    (initial.domains || [initial.domain]).includes("image") ? "result" : "attachment"
  );
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [pane, setPane] = useState<"write" | "preview">("write");
  const textRef = useRef<HTMLTextAreaElement>(null);
  const toolbarRef = useRef<EditorToolbarHandle>(null);
  const hoverRole = useRef<Role | null>(null);
  const pasting = useRef(false);
  const newTaxonRef = useRef<HTMLInputElement>(null);
  const copyMedia = useCopyMediaMenu();
  const histRef = useRef<{ past: TextSnap[]; future: TextSnap[]; lastPush: number; coalescing: boolean }>({
    past: [],
    future: [],
    lastPush: 0,
    coalescing: false,
  });
  const selRef = useRef({ start: 0, end: 0 });

  function readSel() {
    const el = textRef.current;
    if (!el) return selRef.current;
    return { start: el.selectionStart, end: el.selectionEnd };
  }

  function rememberSel() {
    selRef.current = readSel();
  }

  function restoreSnap(snap: TextSnap) {
    setBody(snap.text);
    requestAnimationFrame(() => {
      const el = textRef.current;
      if (!el) return;
      el.focus();
      const max = snap.text.length;
      el.setSelectionRange(Math.min(snap.start, max), Math.min(snap.end, max));
      selRef.current = { start: Math.min(snap.start, max), end: Math.min(snap.end, max) };
    });
  }

  function commitHistory(sel = readSel()) {
    const h = histRef.current;
    const snap: TextSnap = { text: body, ...sel };
    const last = h.past[h.past.length - 1];
    if (last && last.text === snap.text) return;
    h.past.push(snap);
    if (h.past.length > 100) h.past.shift();
    h.future = [];
  }

  function undoBody() {
    const h = histRef.current;
    if (!h.past.length) return;
    h.coalescing = false;
    const prev = h.past.pop()!;
    h.future.push({ text: body, ...readSel() });
    restoreSnap(prev);
  }

  function redoBody() {
    const h = histRef.current;
    if (!h.future.length) return;
    h.coalescing = false;
    const next = h.future.pop()!;
    h.past.push({ text: body, ...readSel() });
    restoreSnap(next);
  }

  useEffect(() => {
    setTypeList(types);
    setDomainList(domains);
  }, [types, domains]);

  function startAddTaxon(kind: "type" | "domain") {
    setAddingKind(kind);
    setNewTaxonLabel("");
    requestAnimationFrame(() => newTaxonRef.current?.focus());
  }

  async function createTaxonInline() {
    const kind = addingKind;
    const label = newTaxonLabel.trim();
    if (!kind || !label || taxonBusy) return;
    setErr("");
    setTaxonBusy(true);
    const res = await fetch("/api/taxons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, label }),
    });
    const data = await res.json();
    setTaxonBusy(false);
    if (!res.ok) {
      setErr(data.error || "Не добавилось");
      return;
    }
    const taxon = data.taxon as Taxon;
    if (kind === "type") {
      setTypeList((list) => [...list, taxon]);
      setType(taxon.slug);
    } else {
      setDomainList((list) => [...list, taxon]);
      setSelectedDomains((prev) => (prev.includes(taxon.slug) ? prev : [...prev, taxon.slug]));
      if (taxon.slug === "image" && role === "attachment") setRole("result");
    }
    setNewTaxonLabel("");
    setAddingKind(null);
    router.refresh();
  }

  function applyEdit(next: Edit) {
    histRef.current.coalescing = false;
    commitHistory();
    setBody(next.text);
    requestAnimationFrame(() => {
      const el = textRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(next.start, next.end);
      selRef.current = { start: next.start, end: next.end };
    });
  }

  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const images = collectClipboardImages(e);
      const videos = collectClipboardVideos(e);
      const pdfs = collectClipboardPdfs(e);
      if (!images.length && !videos.length && !pdfs.length) return;
      if (pasting.current) {
        e.preventDefault();
        return;
      }
      e.preventDefault();
      const inText = document.activeElement === textRef.current;
      const nextRole: Role =
        hoverRole.current ||
        (inText ? "inline" : selectedDomains.includes("image") ? "result" : "attachment");
      void (async () => {
        if (videos.length) {
          const videoRole = roleForVideo(nextRole);
          if (!videoRole) {
            setErr("Видео нельзя сделать обложкой. Выберите «результат», «референс» или «файл».");
            return;
          }
          await uploadMany(videos, videoRole, false);
          return;
        }
        if (images.length) await uploadMany(images, nextRole, inText);
        if (pdfs.length) await uploadMany(pdfs, "attachment", false);
      })();
    }
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [selectedDomains, noteId]);

  async function reloadFiles() {
    const res = await fetch(`/api/notes/${noteId}`);
    const data = await res.json();
    if (data.files) setFiles(data.files);
  }

  async function uploadMany(list: File[], nextRole: Role, insertInline: boolean) {
    if (pasting.current) return;
    pasting.current = true;
    setErr("");
    try {
      for (const file of list) {
        const fd = new FormData();
        fd.set("noteId", String(noteId));
        fd.set("role", nextRole);
        fd.set("file", file);
        const res = await fetch("/api/files", { method: "POST", body: fd });
        const data = await res.json();
        if (!res.ok) {
          setErr(data.error || "Не удалось загрузить");
          return;
        }
        if (insertInline && data.id) {
          const tag = `![](/media/${data.id})`;
          setBody((b) => {
            const el = textRef.current;
            if (!el) return `${b}\n${tag}\n`;
            const start = el.selectionStart;
            const end = el.selectionEnd;
            return b.slice(0, start) + tag + b.slice(end);
          });
        }
      }
      await reloadFiles();
    } finally {
      pasting.current = false;
    }
  }

  async function changeRole(fileId: number, nextRole: Role) {
    setErr("");
    const prev = files;
    setFiles((list) => list.map((f) => (f.file_id === fileId ? { ...f, role: nextRole } : f)));
    const res = await fetch(`/api/files/${fileId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ noteId, role: nextRole }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setFiles(prev);
      setErr(data.error || "Не удалось сменить роль");
      return;
    }
    await reloadFiles();
  }

  async function removeFile(fileId: number) {
    setErr("");
    const res = await fetch(`/api/files/${fileId}?noteId=${noteId}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(data.error || "Не удалось убрать файл");
      return;
    }
    setFiles((prev) => prev.filter((f) => f.file_id !== fileId));
    setBody((b) =>
      b
        .replace(new RegExp(`!\\[[^\\]]*\\]\\(/media/${fileId}\\)`, "g"), "")
        .replace(/\n{3,}/g, "\n\n")
    );
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const list = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (list.length) await uploadMany(list, role, false);
  }

  async function onPickVideo(e: React.ChangeEvent<HTMLInputElement>) {
    const list = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (!list.length) return;
    const videoRole = roleForVideo(role);
    if (!videoRole) {
      setErr("Видео нельзя сделать обложкой. Выберите «результат», «референс» или «файл».");
      return;
    }
    await uploadMany(list, videoRole, false);
  }

  async function onPickDoc(e: React.ChangeEvent<HTMLInputElement>) {
    const list = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (!list.length) return;
    const pdfs = list.filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    if (!pdfs.length) {
      setErr("В этот список кладут PDF");
      return;
    }
    await uploadMany(pdfs, "attachment", false);
  }

  async function save() {
    setBusy(true);
    setErr("");
    const res = await fetch(`/api/notes/${noteId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, type, domains: selectedDomains, body, source }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setErr(data.error || "Не сохранилось");
      return;
    }
    router.push(libraryReturnHref());
    router.refresh();
  }

  async function cancel() {
    if (initial.draft) {
      await fetch(`/api/notes/${noteId}`, { method: "DELETE" });
    }
    router.push(initial.draft ? libraryReturnHref() : `/n/${noteId}`);
    router.refresh();
  }

  const mediaFiles = files.filter((f) => !isDocFile(f.mime));
  const docFiles = files.filter((f) => isDocFile(f.mime));
  function renderSave() {
    return (
      <button className="btn primary" type="button" disabled={busy} onClick={() => void save()}>
        {busy ? "Сохраняю…" : "Сохранить"}
      </button>
    );
  }

  return (
    <div className="editor-page">
      <div className="crumbs">
        <LibraryLink>Библиотека</LibraryLink>
        <span>/</span>
        <span>{initial.draft ? "Новая заметка" : "Правка"}</span>
      </div>
      <div className="form">
        <div className="actions" style={{ marginLeft: 0 }}>
          {renderSave()}
        </div>
        <label>
          Заголовок
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Как назвать" />
        </label>
        <div className="row-2">
          <div>
            <label>
              Тип
              <select value={type} onChange={(e) => setType(e.target.value)}>
                {typeList.map((t) => (
                  <option key={t.slug} value={t.slug}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            {addingKind === "type" ? (
              <span className="taxon-quick">
                <input
                  ref={newTaxonRef}
                  value={newTaxonLabel}
                  onChange={(e) => setNewTaxonLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void createTaxonInline();
                    }
                    if (e.key === "Escape") setAddingKind(null);
                  }}
                  placeholder="Название типа"
                />
                <button className="btn" type="button" disabled={taxonBusy || !newTaxonLabel.trim()} onClick={() => void createTaxonInline()}>
                  {taxonBusy ? "…" : "Добавить"}
                </button>
                <button className="btn ghost" type="button" onClick={() => setAddingKind(null)}>
                  Отмена
                </button>
              </span>
            ) : (
              <button className="btn ghost taxon-quick-open" type="button" onClick={() => startAddTaxon("type")}>
                Новый тип
              </button>
            )}
          </div>
          <div>
            <label>
              Области
              <div className="chip-list">
                {domainList.map((d) => {
                  const on = selectedDomains.includes(d.slug);
                  return (
                    <button
                      key={d.slug}
                      type="button"
                      className={`chip ${on ? "on" : ""}`}
                      onClick={() => {
                        setSelectedDomains((prev) => {
                          if (on) {
                            if (prev.length === 1) return prev;
                            return prev.filter((x) => x !== d.slug);
                          }
                          const next = [...prev, d.slug];
                          if (d.slug === "image" && role === "attachment") setRole("result");
                          return next;
                        });
                      }}
                    >
                      {d.label}
                    </button>
                  );
                })}
                {addingKind !== "domain" ? (
                  <button className="chip chip-add" type="button" onClick={() => startAddTaxon("domain")}>
                    + область
                  </button>
                ) : null}
              </div>
            </label>
            {addingKind === "domain" ? (
              <span className="taxon-quick">
                <input
                  ref={newTaxonRef}
                  value={newTaxonLabel}
                  onChange={(e) => setNewTaxonLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void createTaxonInline();
                    }
                    if (e.key === "Escape") setAddingKind(null);
                  }}
                  placeholder="Название области"
                />
                <button className="btn" type="button" disabled={taxonBusy || !newTaxonLabel.trim()} onClick={() => void createTaxonInline()}>
                  {taxonBusy ? "…" : "Добавить"}
                </button>
                <button className="btn ghost" type="button" onClick={() => setAddingKind(null)}>
                  Отмена
                </button>
              </span>
            ) : null}
          </div>
        </div>
        <label>
          Источник
          <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="https://…" />
        </label>

        <div
          className="upload-bar"
          onMouseEnter={() => {
            hoverRole.current = role;
          }}
          onMouseLeave={() => {
            hoverRole.current = null;
          }}
        >
          <label style={{ textTransform: "none", letterSpacing: 0 }}>
            Прикрепить как
            <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="cover">обложку</option>
              <option value="result">результат</option>
              <option value="reference">референс</option>
              <option value="attachment">файл</option>
            </select>
          </label>
          <label className="btn" style={{ textTransform: "none", letterSpacing: 0 }}>
            Выбрать картинку
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={onPick} />
          </label>
          <label className="btn" style={{ textTransform: "none", letterSpacing: 0 }}>
            Выбрать видео
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
              multiple
              hidden
              onChange={onPickVideo}
            />
          </label>
          <span className="hint">Картинка ещё и Ctrl+V. Видео — mp4, webm или mov, до 500 МБ.</span>
        </div>
        <IllustrateButton
          noteId={noteId}
          hasKey={hasAiKey}
          gallery={mediaFiles}
          defaultPrompt={[title, body.slice(0, 400)].filter(Boolean).join("\n\n")}
          defaultRole={role === "attachment" ? "result" : role}
          onDone={() => void reloadFiles()}
        />

        {mediaFiles.length > 0 && (
          <div className="gallery">
            {mediaFiles.map((f) => {
              const video = isVideoFile(f.mime);
              return (
                <figure key={f.id} className={video ? "is-video" : undefined}>
                  <button
                    type="button"
                    className="gallery-x"
                    title={video ? "Убрать видео" : "Убрать картинку"}
                    onClick={() => void removeFile(f.file_id)}
                  >
                    ×
                  </button>
                  <NoteMedia
                    mime={f.mime}
                    url={f.url}
                    name={f.orig_name}
                    onContextMenu={copyMedia.onContextMenu}
                  />
                  <figcaption>
                    <label className="gallery-role">
                      <span className="sr-only">{video ? "Роль видео" : "Роль картинки"}</span>
                      <select
                        value={f.role}
                        onChange={(e) => void changeRole(f.file_id, e.target.value as Role)}
                      >
                        {video ? null : <option value="cover">Обложка</option>}
                        <option value="result">Результат</option>
                        <option value="reference">Референс</option>
                        <option value="attachment">Файл</option>
                        {video ? null : <option value="inline">В тексте</option>}
                      </select>
                    </label>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        )}

        <div className="editor-text">
          <div className="editor-text-head">
            <span className="fmt-heading">Текст</span>
            <div className="pane-tabs">
              <button type="button" className={`pane-tab ${pane === "write" ? "on" : ""}`} onClick={() => setPane("write")}>
                Разметка
              </button>
              <button type="button" className={`pane-tab ${pane === "preview" ? "on" : ""}`} onClick={() => setPane("preview")}>
                Как будет
              </button>
            </div>
          </div>
          <EditorToolbar ref={toolbarRef} value={body} textareaRef={textRef} onApply={applyEdit} />
          <textarea
            ref={textRef}
            className={pane === "preview" ? "is-hidden" : undefined}
            value={body}
            onSelect={rememberSel}
            onClick={rememberSel}
            onKeyUp={rememberSel}
            onChange={(e) => {
              const now = Date.now();
              const h = histRef.current;
              if (!h.coalescing || now - h.lastPush > 400) {
                commitHistory(selRef.current);
              }
              h.coalescing = true;
              h.lastPush = now;
              setBody(e.target.value);
            }}
            onKeyDown={(e) => {
              selRef.current = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd };
              const hist = historyShortcut(e);
              if (hist === "undo") {
                e.preventDefault();
                undoBody();
                return;
              }
              if (hist === "redo") {
                e.preventDefault();
                redoBody();
                return;
              }
              if (toolbarRef.current?.onFormatKey(e)) e.preventDefault();
            }}
            placeholder="Markdown, промпт, инструкция…"
          />
          {pane === "preview" ? (
            <div className="editor-preview">
              {body.trim() ? <Markdown source={body} /> : <p className="hint">Пока пусто — переключитесь на «Разметка».</p>}
            </div>
          ) : null}
        </div>
        <div className="attach-docs">
          <div className="attach-docs-head">
            <span className="fmt-heading">Файлы</span>
            <label className="btn" style={{ textTransform: "none", letterSpacing: 0 }}>
              Выбрать PDF
              <input type="file" accept="application/pdf,.pdf" multiple hidden onChange={onPickDoc} />
            </label>
          </div>
          <p className="hint">Не картинка и не видео — PDF, до 50 МБ.</p>
          {docFiles.length > 0 ? (
            <ul className="file-list">
              {docFiles.map((f) => (
                <li key={f.id} className="file-row">
                  <a href={f.url} target="_blank" rel="noreferrer">
                    {f.orig_name || "файл.pdf"}
                  </a>
                  <button type="button" className="btn ghost" onClick={() => void removeFile(f.file_id)}>
                    Убрать
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {err ? <p className="error">{err}</p> : null}
        <div className="actions" style={{ marginLeft: 0 }}>
          {renderSave()}
          <button className="btn ghost" type="button" onClick={cancel}>
            Отмена
          </button>
        </div>
      </div>
      {copyMedia.ui}
    </div>
  );
}
