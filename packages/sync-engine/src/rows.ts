import type { Tables } from "@lifeline/database";

/** Synced tables, parents first: a row is only sent after what it refers to. */
export const KINDS = ["categories", "tags", "memories", "attachments", "memory_tags"] as const;
export type Kind = (typeof KINDS)[number];

/** Set by the server, so never sent. */
type ServerColumn = "user_id" | "revision" | "updated_at";
export type RowData<K extends Kind = Kind> = Omit<Tables<K>, ServerColumn>;
export type ServerRow<K extends Kind = Kind> = RowData<K> & { revision: number };

type Fields = {
  [K in Kind]: Exclude<keyof RowData<K>, "id" | "created_at" | "edited_at" | "deleted_at">[];
};

/** The columns a person can change, which are merged one by one. */
export const FIELDS: Fields = {
  categories: ["name", "color", "icon"],
  tags: ["name"],
  memories: [
    "title",
    "description",
    "memory_type",
    "start_date",
    "end_date",
    "date_precision",
    "category_id",
    "is_favorite",
    "metadata",
  ],
  attachments: [
    "memory_id",
    "file_name",
    "file_path",
    "file_type",
    "file_size",
    "preview_path",
    "uploaded_at",
  ],
  memory_tags: ["memory_id", "tag_id"],
};

/** Columns whose old text is worth keeping when a conflict is decided against it. */
export const TEXT_FIELDS = ["title", "description", "name"];

export function rowId(kind: Kind, row: Record<string, unknown>): string {
  return kind === "memory_tags" ? `${row.memory_id}:${row.tag_id}` : String(row.id);
}

/** Only the columns this version of the app knows, so a newer server does not confuse it. */
export function toData<K extends Kind>(kind: K, row: ServerRow<K>): RowData<K> {
  const source = row as Record<string, unknown>;
  const columns = [...FIELDS[kind], "created_at", "edited_at", "deleted_at"] as string[];
  if (kind !== "memory_tags") columns.push("id");
  return Object.fromEntries(columns.map((name) => [name, source[name] ?? null])) as RowData<K>;
}

/** Equal content, whatever order the database returned the keys in. */
export function isSame(a: unknown, b: unknown): boolean {
  return stable(a) === stable(b);
}

function stable(value: unknown): string {
  return JSON.stringify(value ?? null, (_, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)))
      : item,
  );
}
