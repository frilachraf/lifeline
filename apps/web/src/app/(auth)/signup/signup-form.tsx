"use client";

import { MIN_PASSWORD_LENGTH } from "@lifeline/shared";
import { TextField } from "@lifeline/ui";
import Link from "next/link";
import { useActionState } from "react";
import { CheckEmail } from "@/components/check-email";
import { FormError, SubmitButton } from "@/components/form-parts";
import { PageTitle } from "@/components/page-title";
import { signUp } from "../actions";

export function SignupForm() {
  const [state, action] = useActionState(signUp, {});
  if (state.done) {
    return <CheckEmail email={state.values?.email}>We sent a confirmation link to</CheckEmail>;
  }
  return (
    <>
      <PageTitle title="Start your archive" subtitle="One private place for a whole life." />
      <form action={action} noValidate className="mt-7 space-y-5">
        <TextField
          label="Your name"
          name="fullName"
          autoComplete="name"
          defaultValue={state.values?.fullName}
          error={state.fieldErrors?.fullName?.[0]}
        />
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={state.values?.email}
          error={state.fieldErrors?.email?.[0]}
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
          error={state.fieldErrors?.password?.[0]}
        />
        <FormError>{state.error}</FormError>
        <SubmitButton pendingLabel="Creating your archive…">Create my archive</SubmitButton>
      </form>
      <p className="mt-6 text-center text-sm text-ink-soft">
        Already have one?{" "}
        <Link href="/login" className="font-bold text-ink underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </>
  );
}
