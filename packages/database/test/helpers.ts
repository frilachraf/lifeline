import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { inject } from "vitest";
import type { Database } from "../src";

const { url, publishableKey, secretKey } = inject("supabase");
const options = { auth: { persistSession: false, autoRefreshToken: false } };

export const admin = createClient<Database>(url, secretKey, options);
export const anonymous = createClient<Database>(url, publishableKey, options);

/** A new confirmed user, signed in with the same key and rules as the real apps. */
export async function createUser() {
  const email = `${randomUUID()}@lifeline.test`;
  const password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Test Person" },
  });
  if (error) throw error;
  const client = createClient<Database>(url, publishableKey, options);
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return { id: data.user.id, client, remove: () => admin.auth.admin.deleteUser(data.user.id) };
}

export type TestUser = Awaited<ReturnType<typeof createUser>>;
