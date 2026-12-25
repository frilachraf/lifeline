import { type Attachment, isVideo, type Memory } from "@lifeline/shared";

/** A stable address for a private file. See app/media/[...path]/route.ts. */
export function mediaUrl(path: string): string {
  return `/media/${path}`;
}

/** The small picture that stands for a file, or null when there is none. */
export function previewUrl(file: Attachment): string | null {
  if (file.previewPath) return mediaUrl(file.previewPath);
  return isVideo(file) ? null : mediaUrl(file.path);
}

/** The picture on the memory's card. */
export function coverUrl(memory: Memory): string | null {
  for (const file of memory.attachments) {
    const url = previewUrl(file);
    if (url) return url;
  }
  return null;
}
