"use client";

import { TextField } from "@lifeline/ui";
import Link from "next/link";
import { useActionState } from "react";
import { CheckEmail } from "@/components/check-email";
import { FormError, SubmitButton } from "@/components/form-parts";
import { PageTitle } from "@/components/page-title";
import { sendResetLink } from "../actions";

export function ForgotPasswordForm() {
  const [state, action] = useActionState(sendResetLink, {});
  if (state.done) {
    return (
      <CheckEmail email={state.values?.email}>
        If there is an archive for this address, we sent a link to
      </CheckEmail>
    );
  }
  return (
    <>
      <PageTitle title="Forgot your password?" subtitle="It happens. We’ll send you a link." />
      <form action={action} noValidate className="mt-7 space-y-5">
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={state.values?.email}
          error={state.fieldErrors?.email?.[0]}
        />
        <FormError>{state.error}</FormError>
        <SubmitButton pendingLabel="Sending…">Send reset link</SubmitButton>
      </form>
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="font-bold underline underline-offset-4">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
