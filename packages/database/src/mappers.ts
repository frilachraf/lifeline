import {
  type Attachment,
  type Memory,
  type MemoryInput,
  type Profile,
  parseLocalDate,
} from "@lifeline/shared";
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

/** What a memory is read with. The joined parts are absent on plain rows. */
type MemoryRow = Tables<"memories"> & {
  attachments?: Tables<"attachments">[];
  memory_tags?: { tags: { name: string } | null }[];
};

export function toAttachment(row: Tables<"attachments">): Attachment {
  return {
    id: row.id,
    memoryId: row.memory_id,
    fileName: row.file_name,
    fileType: row.file_type,
    fileSize: row.file_size,
    path: row.file_path,
    previewPath: row.preview_path,
  };
}

export function toMemory(row: MemoryRow): Memory {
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
    tags: (row.memory_tags ?? [])
      .flatMap(({ tags }) => (tags ? [tags.name] : []))
      .sort((a, b) => a.localeCompare(b)),
    attachments: (row.attachments ?? []).map(toAttachment),
    revision: row.revision,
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
