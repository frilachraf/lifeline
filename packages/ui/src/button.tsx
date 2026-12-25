import type { ComponentProps } from "react";

const VARIANTS = {
  /** The one main action on a screen, such as "Save memory". */
  primary: "h-[49px] rounded-action bg-ink px-6 text-[15px] text-sheet hover:bg-ink/85",
  /** Figma "Control / Ink button". */
  outline:
    "h-11 rounded-control border border-rule bg-sheet px-3 text-sm text-ink hover:border-ink-soft",
};

export function Button({
  variant = "primary",
  className = "",
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof VARIANTS }) {
  return (
    <button
      type={type}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 font-bold transition-colors disabled:cursor-default disabled:opacity-60 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
