export type IconName =
  | "calendar"
  | "camera"
  | "clip"
  | "clock"
  | "close"
  | "folder"
  | "grid"
  | "heart"
  | "left"
  | "minus"
  | "notebook"
  | "pencil"
  | "photo"
  | "pin"
  | "plus"
  | "right"
  | "search"
  | "settings"
  | "star"
  | "timeline";

export type StickerName = "cup" | "heart" | "loop" | "mountain" | "spark" | "star";

interface MarkProps {
  size?: number;
  className?: string;
}

// Marks are decoration. The control or text next to them carries the meaning.

export function Icon({ name, size = 21, className = "" }: MarkProps & { name: IconName }) {
  return (
    <span
      aria-hidden="true"
      className={`mark mark-icon-${name} ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

export function Sticker({ name, size = 31, className = "" }: MarkProps & { name: StickerName }) {
  return (
    <span
      aria-hidden="true"
      className={`mark mark-sticker-${name} ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
