import { type ComponentProps, type ReactNode, useId } from "react";

interface FieldProps {
  label: string;
  error?: string;
  hint?: string;
}

const CONTROL =
  "w-full rounded-control border bg-sheet px-[15px] text-[15px] text-ink placeholder:text-ink-soft";

function Field({
  id,
  label,
  error,
  hint,
  className = "",
  children,
}: FieldProps & { id: string; className?: string; children: ReactNode }) {
  const note = error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold">
        {label}
      </label>
      {children}
      {note && (
        <p id={`${id}-note`} className={`mt-1.5 text-sm ${error ? "text-alert" : "text-ink-soft"}`}>
          {note}
        </p>
      )}
    </div>
  );
}

/** What every control needs so that its message is announced and its border matches. */
function controlProps(id: string, { error, hint }: FieldProps, size: string) {
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": (error ?? hint) ? `${id}-note` : undefined,
    className: `${CONTROL} ${size} ${error ? "border-alert" : "border-rule"}`,
  };
}

export function TextField({
  label,
  error,
  hint,
  className,
  ...props
}: ComponentProps<"input"> & FieldProps) {
  const id = useId();
  const field = { label, error, hint };
  return (
    <Field id={id} className={className} {...field}>
      <input {...controlProps(id, field, "h-[47px]")} {...props} />
    </Field>
  );
}

export function TextArea({
  label,
  error,
  hint,
  className,
  ...props
}: ComponentProps<"textarea"> & FieldProps) {
  const id = useId();
  const field = { label, error, hint };
  return (
    <Field id={id} className={className} {...field}>
      <textarea {...controlProps(id, field, "min-h-[120px] py-3 leading-relaxed")} {...props} />
    </Field>
  );
}

export function SelectField({
  label,
  error,
  hint,
  className,
  ...props
}: ComponentProps<"select"> & FieldProps) {
  const id = useId();
  const field = { label, error, hint };
  return (
    <Field id={id} className={className} {...field}>
      <select {...controlProps(id, field, "h-[47px]")} {...props} />
    </Field>
  );
}
