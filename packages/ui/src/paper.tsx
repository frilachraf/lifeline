import type { ReactNode } from "react";

/** Figma "Paper / Taped photograph". The image fills the frame at 141 × 94 proportions. */
export function TapedPhoto({
  caption,
  children,
  className = "",
}: {
  caption: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <figure
      className={`relative rounded-photo border border-rule bg-sheet p-1.5 shadow-paper ${className}`}
    >
      <span
        aria-hidden="true"
        className="absolute -top-2.5 left-1/2 h-[17px] w-[60px] -translate-x-1/2 -rotate-7 bg-tape/80"
      />
      <div className="aspect-[141/94] overflow-hidden">{children}</div>
      <figcaption className="pt-1.5 pb-0.5 text-center font-hand text-xl leading-tight">
        {caption}
      </figcaption>
    </figure>
  );
}

/** A torn-off note, as used for written memories. */
export function PaperNote({
  title,
  children,
  className = "",
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`border border-rule bg-sheet px-3 pt-4 pb-3 font-hand shadow-paper ${className}`}
    >
      <p className="text-[23px] leading-tight">{title}</p>
      <p className="mt-1 text-lg leading-tight">{children}</p>
    </div>
  );
}
