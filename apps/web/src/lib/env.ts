import { z } from "zod";

const result = z
  .object({ url: z.url(), publishableKey: z.string().min(1) })
  // Next.js replaces these at build time, so they must be written out in full.
  .safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });

if (!result.success) {
  throw new Error(
    "Supabase is not configured. Copy apps/web/.env.example to apps/web/.env.local and fill it in.",
  );
}

export const supabaseEnv = result.data;
