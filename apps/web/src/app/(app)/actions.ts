"use server";

import { birthdaySchema, type LocalDate } from "@lifeline/shared";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { type FormState, failed, invalid } from "@/lib/form-state";
import { createClient, getUserId } from "@/lib/supabase/server";
import { THEME_COOKIE, themeSchema } from "@/lib/theme";

export async function signOut() {
  const supabase = await createClient();
  // Only this browser. Other devices may still have memories waiting to sync.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}

export async function saveBirthday(_: FormState, formData: FormData): Promise<FormState> {
  const input = z.object({ birthday: birthdaySchema }).safeParse(Object.fromEntries(formData));
  if (!input.success) return invalid(input.error, formData);
  const userId = await getUserId();
  if (!userId) redirect("/login");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ birthday: input.data.birthday })
    .eq("id", userId)
    .select("id");
  // An update that matches no row is not an error for Postgres, but nothing was saved.
  if (error || data.length === 0) {
    console.error("Saving the birthday failed", error?.code, error?.message);
    return failed("We couldn’t save that. Please try again.", formData);
  }
  revalidatePath("/");
  return { done: true };
}

/** Name and birthday, from the settings page. Throws when nothing was saved. */
export async function saveProfile(input: { fullName: string; birthday: LocalDate }): Promise<void> {
  const { fullName, birthday } = z
    .object({ fullName: z.string().trim().max(120), birthday: birthdaySchema })
    .parse(input);
  const userId = await getUserId();
  if (!userId) redirect("/login");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ full_name: fullName, birthday })
    .eq("id", userId)
    .select("id");
  if (error || data.length === 0) throw new Error(`Saving the profile failed: ${error?.code}`);
  revalidatePath("/", "layout");
}

export async function saveTheme(formData: FormData) {
  const theme = themeSchema.safeParse(formData.get("theme"));
  if (!theme.success) return;
  (await cookies()).set(THEME_COOKIE, theme.data, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
  });
}
