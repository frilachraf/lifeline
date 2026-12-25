"use client";

import { TextField } from "@lifeline/ui";
import Link from "next/link";
import { useActionState } from "react";
import { FormError, SubmitButton } from "@/components/form-parts";
import { signIn } from "../actions";

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signIn, {});
  return (
    <form action={action} noValidate className="mt-7 space-y-5">
      {next && <input type="hidden" name="next" value={next} />}
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email?.[0]}
      />
      <div>
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          error={state.fieldErrors?.password?.[0]}
        />
        <Link
          href="/forgot-password"
          className="mt-2 inline-block text-sm text-ink-soft underline underline-offset-4 hover:text-ink"
        >
          Forgot your password?
        </Link>
      </div>
      <FormError>{state.error}</FormError>
      <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
    </form>
  );
}
