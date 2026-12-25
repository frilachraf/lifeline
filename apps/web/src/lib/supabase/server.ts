import "server-only";
import type { Database } from "@lifeline/database";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { supabaseEnv } from "../env";

export async function createClient() {
  const store = await cookies();
  return createServerClient<Database>(supabaseEnv.url, supabaseEnv.publishableKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) store.set(name, value, options);
        } catch {
          // Server Components cannot set cookies. src/proxy.ts has already
          // refreshed the session for this request, so nothing is lost.
        }
      },
    },
  });
}

/** The signed-in user's id, or null. The token's signature is verified. */
export const getUserId = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub ?? null;
});
