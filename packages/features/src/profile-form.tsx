"use client";

import { birthdaySchema, type LocalDate } from "@lifeline/shared";
import { Button, TextField } from "@lifeline/ui";
import { type FormEvent, useState } from "react";
import { saveProblem } from "./errors";
import { FormError } from "./form-error";

/** The name and birthday. The timeline starts on the birthday. */
export function ProfileForm({
  fullName,
  birthday,
  submitLabel,
  onSave,
}: {
  fullName: string;
  birthday: LocalDate | null;
  submitLabel: string;
  onSave: (profile: { fullName: string; birthday: LocalDate }) => Promise<void>;
}) {
  const [error, setError] = useState<string>();
  const [dateError, setDateError] = useState<string>();
  const [status, setStatus] = useState<"saving" | "saved">();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const date = birthdaySchema.safeParse(form.get("birthday"));
    setDateError(date.error?.issues[0]?.message);
    setError(undefined);
    if (!date.success) return;
    setStatus("saving");
    try {
      await onSave({ fullName: String(form.get("fullName")).trim(), birthday: date.data });
      setStatus("saved");
    } catch (problem) {
      setStatus(undefined);
      setError(saveProblem(problem));
    }
  }

  return (
    <form
      onSubmit={save}
      onChange={() => setStatus(undefined)}
      noValidate
      className="max-w-[396px] space-y-5"
    >
      <TextField
        label="Your name (optional)"
        name="fullName"
        maxLength={120}
        autoComplete="name"
        defaultValue={fullName}
      />
      <TextField
        label="When were you born?"
        name="birthday"
        type="date"
        autoComplete="bday"
        hint="Your timeline starts on this day."
        defaultValue={birthday ?? undefined}
        error={dateError}
      />
      <FormError>{error}</FormError>
      <div className="flex items-center gap-4">
        <Button type="submit" disabled={status === "saving"}>
          {status === "saving" ? "Saving…" : submitLabel}
        </Button>
        <span role="status" className="text-sm">
          {status === "saved" && "Saved."}
        </span>
      </div>
    </form>
  );
}
