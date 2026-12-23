import type { MouseEventHandler } from "react";

export function isVideoFile(mime: string) {
  return mime.startsWith("video/");
}

export function isDocFile(mime: string) {
  return mime === "application/pdf";
}

export function NoteMedia({
  mime,
  url,
  name,
  onContextMenu,
}: {
  mime: string;
  url: string;
  name: string;
  onContextMenu?: MouseEventHandler<HTMLImageElement | HTMLVideoElement>;
}) {
  if (isVideoFile(mime)) {
    return (
      <video src={url} controls preload="metadata" playsInline onContextMenu={onContextMenu} />
    );
  }
  return <img src={url} alt={name} onContextMenu={onContextMenu} />;
}
