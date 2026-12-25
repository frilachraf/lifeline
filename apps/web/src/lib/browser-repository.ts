import { createSupabaseRepository, type Database, type MemoryRepository } from "@lifeline/database";
import { createBrowserClient } from "@supabase/ssr";
import { supabaseEnv } from "./env";

let repository: MemoryRepository | undefined;

/**
 * Saves go straight from the browser to Supabase, so that a 50 MB video does
 * not pass through our server. Row Level Security is what allows each change.
 */
export function browserRepository(): MemoryRepository {
  repository ??= createSupabaseRepository(
    createBrowserClient<Database>(supabaseEnv.url, supabaseEnv.publishableKey),
  );
  return repository;
}
