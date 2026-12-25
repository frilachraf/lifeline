"use client";

import { MIN_PASSWORD_LENGTH } from "@lifeline/shared";
import { TextField } from "@lifeline/ui";
import { useActionState } from "react";
import { FormError, SubmitButton } from "@/components/form-parts";
import { resetPassword } from "../actions";

export function ResetPasswordForm() {
  const [state, action] = useActionState(resetPassword, {});
  return (
    <form action={action} noValidate className="mt-7 space-y-5">
      <TextField
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        error={state.fieldErrors?.password?.[0]}
      />
      <FormError>{state.error}</FormError>
      <SubmitButton pendingLabel="Saving…">Save new password</SubmitButton>
    </form>
  );
}
