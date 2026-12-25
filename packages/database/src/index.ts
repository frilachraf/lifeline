export type { SupabaseClient } from "@supabase/supabase-js";
export * from "./database.types";
export * from "./mappers";

/** Private bucket created in supabase/migrations. */
export const ATTACHMENTS_BUCKET = "attachments";

/** Storage policies and a table constraint both rely on this exact layout. */
export function attachmentPath(ids: {
  userId: string;
  memoryId: string;
  attachmentId: string;
  extension: string;
}): string {
  const extension = ids.extension.toLowerCase().replace(/[^a-z0-9]/g, "");
  return `${ids.userId}/${ids.memoryId}/${ids.attachmentId}.${extension || "bin"}`;
}
