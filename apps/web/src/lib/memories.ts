import "server-only";
import { toMemory, toProfile } from "@lifeline/database";
import { firstDayOf, lastDayOf, type Memory, type Profile, type YearMonth } from "@lifeline/shared";
import { redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { createClient, getUserId } from "./supabase/server";

// Everything the signed-in pages read. Row Level Security limits each query to
// the person's own rows.

/** Matches `max_rows` in supabase/config.jsonc. The API never returns more at once. */
const PAGE_SIZE = 1000;

export interface Collection {
  id: string;
  name: string;
  memoryCount: number;
}

export const getProfile = cache(async (): Promise<Profile> => {
  const userId = await getUserId();
  if (!userId) redirect("/login");
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).single();
  if (error) throw error;
  return toProfile(data);
});

/** Memories, newest first. */
export async function listMemories(
  filter: { types?: Memory["type"][]; collectionId?: string } = {},
): Promise<Memory[]> {
  const supabase = await createClient();
  const memories: Memory[] = [];
  for (;;) {
    let query = supabase.from("memories").select("*").is("deleted_at", null);
    if (filter.types) query = query.in("memory_type", filter.types);
    if (filter.collectionId) query = query.eq("category_id", filter.collectionId);
    const { data, error } = await query
      .order("start_date", { ascending: false })
      .order("id")
      .range(memories.length, memories.length + PAGE_SIZE - 1);
    if (error) throw error;
    memories.push(...data.map(toMemory));
    if (data.length < PAGE_SIZE) return memories;
  }
}

/** Memories that touch this month, oldest first. Ones known only by year are left out. */
export async function listMemoriesInMonth(month: YearMonth): Promise<Memory[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memories")
    .select("*")
    .is("deleted_at", null)
    .neq("date_precision", "year")
    .lte("start_date", lastDayOf(month))
    .or(`start_date.gte.${firstDayOf(month)},end_date.gte.${firstDayOf(month)}`)
    .order("start_date")
    .order("id");
  if (error) throw error;
  return data.map(toMemory);
}

/** Null when there is no such memory, or it belongs to someone else. */
export async function getMemory(id: string): Promise<Memory | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memories")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  return data && toMemory(data);
}

export async function listCollections(): Promise<Collection[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, memories(count)")
    .is("deleted_at", null)
    .is("memories.deleted_at", null)
    .order("name");
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    memoryCount: row.memories[0]?.count ?? 0,
  }));
}
