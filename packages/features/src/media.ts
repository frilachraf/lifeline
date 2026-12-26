"use client";

import { type Attachment, isVideo, type Memory } from "@lifeline/shared";
import { usePlatform } from "./platform";

/** Where the small picture that stands for a file is stored, or null when there is none. */
export function previewPath(file: Attachment): string | null {
  return file.previewPath ?? (isVideo(file) ? null : file.path);
}

/** The picture on the memory's card. */
export function useCoverUrl(memory: Memory): string | null {
  const { mediaUrl } = usePlatform();
  for (const file of memory.attachments) {
    const path = previewPath(file);
    if (path) return mediaUrl(path);
  }
  return null;
}
