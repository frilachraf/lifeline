import { type Memory, type MemoryInput, type Profile, parseLocalDate } from "@lifeline/shared";
import type { Tables, TablesInsert } from "./database.types";

// The only place where database column names meet the app's own models.

export function toProfile(row: Tables<"profiles">): Profile {
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    birthday: row.birthday === null ? null : parseLocalDate(row.birthday),
    avatarUrl: row.avatar_url,
  };
}

export function toMemory(row: Tables<"memories">): Memory {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    type: row.memory_type,
    startDate: parseLocalDate(row.start_date),
    endDate: row.end_date === null ? null : parseLocalDate(row.end_date),
    datePrecision: row.date_precision,
    categoryId: row.category_id,
    isFavorite: row.is_favorite,
    metadata: row.metadata as Record<string, unknown>,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toMemoryInsert(id: string, input: MemoryInput): TablesInsert<"memories"> {
  return {
    id,
    title: input.title,
    description: input.description,
    memory_type: input.type,
    start_date: input.startDate,
    end_date: input.endDate,
    date_precision: input.datePrecision,
    category_id: input.categoryId,
    is_favorite: input.isFavorite,
    metadata: input.metadata as TablesInsert<"memories">["metadata"],
  };
}
