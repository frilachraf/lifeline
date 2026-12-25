import { z } from "zod";

/** What a form action reports back to its form. */
export interface FormState {
  /** Something went wrong that is not about one field. */
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** What was typed, so a failed submit does not clear the form. Never passwords. */
  values?: Record<string, string>;
  done?: boolean;
}

export function invalid(error: z.ZodError, formData: FormData): FormState {
  return { fieldErrors: z.flattenError(error).fieldErrors, values: safeValues(formData) };
}

export function failed(error: string, formData: FormData): FormState {
  return { error, values: safeValues(formData) };
}

function safeValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [name, value] of formData) {
    if (typeof value === "string" && name !== "password" && !name.startsWith("$")) {
      values[name] = value;
    }
  }
  return values;
}
