import { type ComponentProps, useId } from "react";

export function TextField({
  label,
  error,
  hint,
  className = "",
  ...props
}: ComponentProps<"input"> & { label: string; error?: string; hint?: string }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        className={`h-[47px] w-full rounded-control border bg-sheet px-[15px] text-[15px] text-ink placeholder:text-ink-soft ${error ? "border-alert" : "border-rule"}`}
        {...props}
      />
      {note && (
        <p id={`${id}-note`} className={`mt-1.5 text-sm ${error ? "text-alert" : "text-ink-soft"}`}>
          {note}
        </p>
      )}
    </div>
  );
}
