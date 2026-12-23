"use client";

import type { MouseEventHandler } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CodeFence } from "./CodeFence";

export function Markdown({
  source,
  onOpenImage,
  onImageContextMenu,
}: {
  source: string;
  onOpenImage?: (src: string, alt?: string) => void;
  onImageContextMenu?: MouseEventHandler<HTMLImageElement | HTMLVideoElement>;
}) {
  return (
    <div className="prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          pre({ children }) {
            return <CodeFence>{children}</CodeFence>;
          },
          img({ src, alt }) {
            const url = typeof src === "string" ? src : "";
            if (!url) return null;
            return (
              <button
                type="button"
                className="md-image"
                onClick={() => onOpenImage?.(url, alt)}
              >
                <img src={url} alt={alt || ""} onContextMenu={onImageContextMenu} />
              </button>
            );
          },
        }}
      >
        {source}
      </ReactMarkdown>
    </div>
  );
}
