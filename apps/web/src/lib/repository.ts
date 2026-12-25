import "server-only";
import { createSupabaseRepository, type MemoryRepository, toProfile } from "@lifeline/database";
import type { Memory, Profile } from "@lifeline/shared";
import { redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { createClient, getUserId } from "./supabase/server";

/** For reading on the server. Changes are made in the browser, see browser-repository.ts. */
export const getRepository = cache(
  async (): Promise<MemoryRepository> => createSupabaseRepository(await createClient()),
);

export const getProfile = cache(async (): Promise<Profile> => {
  const userId = await getUserId();
  if (!userId) redirect("/login");
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).single();
  if (error) throw error;
  return toProfile(data);
});

/** Null for an unknown or malformed id. */
export const findMemory = cache(async (id: string): Promise<Memory | null> => {
  if (!z.uuid().safeParse(id).success) return null;
  return (await getRepository()).get(id);
});
