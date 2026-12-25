import type { Attachment } from "./memory";

/** Matches the limit and types of the bucket in supabase/migrations. */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

/**
 * HEIC is allowed in storage but not offered here: browsers cannot display it.
 * iPhones convert to JPEG by themselves when a page does not ask for HEIC.
 */
export const DISPLAYABLE_FILE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "video/mp4",
  "video/quicktime",
  "video/webm",
];

export function isVideo(file: Pick<Attachment, "fileType">): boolean {
  return file.fileType.startsWith("video/");
}

/** Why a file cannot be added, or null when it can. */
export function fileProblem(file: { name: string; type: string; size: number }): string | null {
  if (/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) {
    return `${file.name} is a HEIC photo, which browsers can’t show. Save it as JPEG first.`;
  }
  if (!DISPLAYABLE_FILE_TYPES.includes(file.type)) {
    return `${file.name} isn’t a photo or video we can show.`;
  }
  if (file.size === 0) return `${file.name} is empty.`;
  if (file.size > MAX_FILE_BYTES) return `${file.name} is larger than 50 MB.`;
  return null;
}
