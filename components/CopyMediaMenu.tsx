"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import {
  blobFromCanvas,
  clampMenuPos,
  copyFromMedia,
  copyMediaDone,
  copyMediaFail,
  copyMediaLabel,
  snapshotVideo,
  writeClipboardImage,
  type CopyMediaKind,
} from "@/lib/copy-media";

function portalHost() {
  const fs = document.fullscreenElement;
  if (fs instanceof HTMLElement && fs.tagName !== "VIDEO") return fs;
  return document.body;
}

type MenuState = {
  x: number;
  y: number;
  kind: CopyMediaKind;
  el: HTMLImageElement | HTMLVideoElement;
  frame?: HTMLCanvasElement;
};

export function useCopyMediaMenu() {
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef(0);
  const closeMenu = useCallback(() => setMenu(null), []);

  const showToast = useCallback((text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 1400);
  }, []);

  const onContextMenu = useCallback((e: MouseEvent<HTMLImageElement | HTMLVideoElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget;
    const kind: CopyMediaKind = el instanceof HTMLVideoElement ? "video" : "image";
    let frame: HTMLCanvasElement | undefined;
    if (el instanceof HTMLVideoElement) {
      try {
        frame = snapshotVideo(el);
      } catch (err) {
        const reason = err instanceof Error && err.message === "empty" ? "empty" : "clipboard";
        showToast(copyMediaFail("video", reason));
        return;
      }
    }
    const nativeVideoFs = kind === "video" && document.fullscreenElement === el;
    if (nativeVideoFs && frame) {
      void blobFromCanvas(frame)
        .then(writeClipboardImage)
        .then(() => showToast(copyMediaDone("video")))
        .catch(() => showToast(copyMediaFail("video", "clipboard")));
      return;
    }
    setMenu({ x: e.clientX, y: e.clientY, kind, el, frame });
  }, [showToast]);

  useEffect(() => {
    return () => window.clearTimeout(toastTimer.current);
  }, []);

  const ui = <CopyMediaMenu menu={menu} toast={toast} onClose={closeMenu} onCopied={showToast} />;
  return { onContextMenu, ui };
}

function CopyMediaMenu({
  menu,
  toast,
  onClose,
  onCopied,
}: {
  menu: MenuState | null;
  toast: string;
  onClose: () => void;
  onCopied: (text: string) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const pos = menu
    ? clampMenuPos(menu.x, menu.y, window.innerWidth, window.innerHeight)
    : { left: 0, top: 0 };

  useEffect(() => {
    function sync() {
      setHost(portalHost());
    }
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  useEffect(() => {
    if (!menu) return;
    function onDown(e: globalThis.MouseEvent) {
      if (rootRef.current?.contains(e.target as Node)) return;
      onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    }
    function onScroll() {
      onClose();
    }
    window.addEventListener("mousedown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [menu, onClose]);

  async function copy() {
    if (!menu || busy) return;
    setBusy(true);
    try {
      if (menu.frame) {
        await writeClipboardImage(await blobFromCanvas(menu.frame));
        onClose();
        onCopied(copyMediaDone(menu.kind));
        return;
      }
      const kind = await copyFromMedia(menu.el);
      onClose();
      onCopied(copyMediaDone(kind));
    } catch (err) {
      const reason = err instanceof Error && err.message === "empty" ? "empty" : "clipboard";
      onClose();
      onCopied(copyMediaFail(menu.kind, reason));
    } finally {
      setBusy(false);
    }
  }

  const node = (
    <>
      {menu ? (
        <div
          ref={rootRef}
          className="media-copy-menu"
          role="menu"
          style={{ left: pos.left, top: pos.top }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <button type="button" role="menuitem" disabled={busy} onClick={() => void copy()}>
            {copyMediaLabel(menu.kind)}
          </button>
        </div>
      ) : null}
      {toast ? (
        <p className="media-copy-toast" role="status">
          {toast}
        </p>
      ) : null}
    </>
  );
  if (!host) return node;
  return createPortal(node, host);
}
