export type CopyMediaKind = "image" | "video";

export function isUsableBitmap(width: number, height: number) {
  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;
}

export function copyMediaLabel(kind: CopyMediaKind) {
  return kind === "video" ? "Копировать кадр" : "Копировать картинку";
}

export function copyMediaDone(kind: CopyMediaKind) {
  return kind === "video" ? "Кадр скопирован" : "Картинка скопирована";
}

export function copyMediaFail(kind: CopyMediaKind, reason: "empty" | "clipboard") {
  if (reason === "empty") {
    return kind === "video" ? "Кадр ещё не загрузился" : "Картинка ещё не загрузилась";
  }
  return "Не удалось скопировать";
}

export function clampMenuPos(
  x: number,
  y: number,
  viewW: number,
  viewH: number,
  menuW = 200,
  menuH = 44
) {
  const pad = 8;
  return {
    left: Math.max(pad, Math.min(x, Math.max(pad, viewW - menuW - pad))),
    top: Math.max(pad, Math.min(y, Math.max(pad, viewH - menuH - pad))),
  };
}

export function blobFromCanvas(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("clipboard"));
    }, "image/png");
  });
}

function canvasPng(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  if (!isUsableBitmap(width, height)) {
    return Promise.reject(new Error("empty"));
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("clipboard"));
  ctx.drawImage(source, 0, 0, width, height);
  return blobFromCanvas(canvas);
}

export function snapshotVideo(video: HTMLVideoElement): HTMLCanvasElement {
  if (!isUsableBitmap(video.videoWidth, video.videoHeight)) {
    throw new Error("empty");
  }
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("clipboard");
  ctx.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
  return canvas;
}

export async function blobFromVideo(video: HTMLVideoElement): Promise<Blob> {
  return blobFromCanvas(snapshotVideo(video));
}

export async function blobFromImage(img: HTMLImageElement): Promise<Blob> {
  if (img.complete && isUsableBitmap(img.naturalWidth, img.naturalHeight)) {
    try {
      return await canvasPng(img, img.naturalWidth, img.naturalHeight);
    } catch {
      /* fetch original bytes */
    }
  }
  const src = img.currentSrc || img.src;
  if (!src) throw new Error("empty");
  const res = await fetch(src);
  if (!res.ok) throw new Error("clipboard");
  const blob = await res.blob();
  if (blob.type === "image/png") return blob;
  const bitmap = await createImageBitmap(blob);
  try {
    return await canvasPng(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

export async function writeClipboardImage(blob: Blob): Promise<void> {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
    throw new Error("clipboard");
  }
  await navigator.clipboard.write([new ClipboardItem({ [blob.type || "image/png"]: blob })]);
}

export async function copyFromMedia(el: HTMLImageElement | HTMLVideoElement): Promise<CopyMediaKind> {
  if (el instanceof HTMLVideoElement) {
    await writeClipboardImage(await blobFromVideo(el));
    return "video";
  }
  await writeClipboardImage(await blobFromImage(el));
  return "image";
}
