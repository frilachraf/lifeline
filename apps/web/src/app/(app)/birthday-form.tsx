"use client";

import { TextField } from "@lifeline/ui";
import { useActionState } from "react";
import { FormError, SubmitButton } from "@/components/form-parts";
import { saveBirthday } from "./actions";

export function BirthdayForm() {
  const [state, action] = useActionState(saveBirthday, {});
  return (
    <form action={action} noValidate className="mt-7 max-w-[396px] space-y-5">
      <TextField
        label="When were you born?"
        name="birthday"
        type="date"
        autoComplete="bday"
        hint="Your timeline starts on this day."
        defaultValue={state.values?.birthday}
        error={state.fieldErrors?.birthday?.[0]}
      />
      <FormError>{state.error}</FormError>
      <SubmitButton pendingLabel="Saving…">Start my timeline</SubmitButton>
    </form>
  );
}
