"use server";

import {
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@lifeline/shared";
import type { AuthError } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { type FormState, failed, invalid } from "@/lib/form-state";
import { safeRedirect } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

function describe(error: AuthError): string {
  switch (error.code) {
    case "invalid_credentials":
      return "That email and password don’t match.";
    case "email_not_confirmed":
      return "Confirm your email first. We sent you a link when you signed up.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many attempts. Wait a few minutes and try again.";
    case "same_password":
      return "Choose a password you haven’t used here before.";
    case "weak_password":
      return "That password is too easy to guess. Try a longer one.";
    case "signup_disabled":
      return "New accounts are turned off.";
    default:
      console.error("Auth request failed", error.code, error.status, error.message);
      return "We couldn’t reach your archive. Check your connection and try again.";
  }
}

/**
 * Where Supabase's standard emails lead back to. The emails in supabase/templates
 * have their own links and do not use it. Supabase only accepts addresses on the
 * project's list of redirect URLs.
 */
async function emailLink(next: string): Promise<string | undefined> {
  const origin = (await headers()).get("origin");
  return origin ? `${origin}/auth/confirm?${new URLSearchParams({ next })}` : undefined;
}

export async function signIn(_: FormState, formData: FormData): Promise<FormState> {
  const input = signInSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return invalid(input.error, formData);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(input.data);
  if (error) return failed(describe(error), formData);
  redirect(safeRedirect(formData.get("next")));
}

export async function signUp(_: FormState, formData: FormData): Promise<FormState> {
  const input = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return invalid(input.error, formData);
  const { email, password, fullName } = input.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName }, emailRedirectTo: await emailLink("/") },
  });
  if (error) return failed(describe(error), formData);
  // Only when email confirmation is turned off in the Supabase project.
  if (data.session) redirect("/");
  // The same answer for an address that already has an account, so this form
  // cannot be used to find out who has one.
  return { done: true, values: { email } };
}

export async function sendResetLink(_: FormState, formData: FormData): Promise<FormState> {
  const input = forgotPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return invalid(input.error, formData);
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(input.data.email, {
    redirectTo: await emailLink("/reset-password"),
  });
  if (error) return failed(describe(error), formData);
  return { done: true, values: { email: input.data.email } };
}

export async function resetPassword(_: FormState, formData: FormData): Promise<FormState> {
  const input = resetPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return invalid(input.error, formData);
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: input.data.password });
  if (error) return failed(describe(error), formData);
  redirect("/");
}
