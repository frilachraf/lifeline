const MAX_SIDE = 900;
const VIDEO_TIMEOUT_MS = 8000;

/**
 * Draws a small copy of a photo, or the first frame of a video. Null when the
 * browser cannot read the file, in which case only the original is kept.
 */
export async function makePreview(file: File): Promise<Blob | null> {
  try {
    if (file.type.startsWith("video/")) return await videoFrame(file);
    const image = await createImageBitmap(file);
    const preview = await shrink(image, image.width, image.height);
    image.close();
    return preview;
  } catch (error) {
    console.warn("No preview for", file.type, error);
    return null;
  }
}

async function shrink(
  source: CanvasImageSource,
  width: number,
  height: number,
): Promise<Blob | null> {
  if (width === 0 || height === 0) return null;
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
  const encode = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.82));
  const webp = await encode("image/webp");
  // Safari cannot write WebP and silently returns a much larger PNG.
  return webp?.type === "image/webp" ? webp : encode("image/jpeg");
}

async function videoFrame(file: File): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Timed out")), VIDEO_TIMEOUT_MS);
      video.onloadeddata = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error("Unreadable video"));
      };
      video.muted = true;
      video.preload = "auto";
      video.src = url;
    });
    return await shrink(video, video.videoWidth, video.videoHeight);
  } finally {
    video.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}
