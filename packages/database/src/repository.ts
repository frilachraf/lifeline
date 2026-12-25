import {
  type Attachment,
  type Collection,
  cleanTags,
  type Memory,
  type MemoryInput,
} from "@lifeline/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, TablesUpdate } from "./database.types";
import { toMemory, toMemoryInsert } from "./mappers";
import { ATTACHMENTS_BUCKET, attachmentPath } from "./storage";

/** The memory changed somewhere else after this copy was read. */
export class ConflictError extends Error {
  constructor() {
    super("This memory was changed somewhere else.");
    this.name = "ConflictError";
  }
}

export interface NewFile {
  /** Chosen by the caller, so sending the same file again replaces it. */
  id: string;
  name: string;
  data: Blob;
  preview: Blob | null;
}

export type MemoryChanges = Partial<
  Pick<Memory, "startDate" | "endDate" | "isFavorite" | "metadata">
>;

/**
 * Everything the screens do with memories. Phase 5 adds an implementation that
 * works on a local database; the screens stay the same.
 */
export interface MemoryRepository {
  /** Newest first. */
  list(): Promise<Memory[]>;
  /** Null when there is no such memory, or it belongs to someone else. */
  get(id: string): Promise<Memory | null>;
  /** Creates the memory. Repeating a save with the same id never makes a second one. */
  create(id: string, input: MemoryInput, tags: string[]): Promise<Memory>;
  /** Replaces the memory, unless it is no longer at `baseRevision`. */
  update(id: string, input: MemoryInput, tags: string[], baseRevision: number): Promise<Memory>;
  /** Changes only the given fields. */
  patch(id: string, changes: MemoryChanges): Promise<void>;
  /** Hides the memory. Its files are kept, so `restore` brings everything back. */
  remove(id: string): Promise<void>;
  restore(id: string): Promise<void>;
  /** Copies the memory with its tags and files. */
  duplicate(memory: Memory, newId: string): Promise<void>;

  addFile(memoryId: string, file: NewFile): Promise<void>;
  /** Deletes the file for good. */
  removeFile(file: Attachment): Promise<void>;

  listCollections(): Promise<Collection[]>;
  /** Creates or renames. */
  saveCollection(collection: Collection): Promise<void>;
  /** The memories in it are kept. */
  removeCollection(id: string): Promise<void>;
}

/** Matches `max_rows` in supabase/config.jsonc. The API never returns more at once. */
const PAGE_SIZE = 1000;
const WITH_DETAILS = "*, attachments(*), memory_tags(tags(name))";
const UNIQUE_VIOLATION = "23505";

const now = () => new Date().toISOString();

export function createSupabaseRepository(client: SupabaseClient<Database>): MemoryRepository {
  function readMemories() {
    return client
      .from("memories")
      .select(WITH_DETAILS)
      .is("deleted_at", null)
      .is("attachments.deleted_at", null)
      .is("memory_tags.deleted_at", null)
      .order("created_at", { referencedTable: "attachments" });
  }

  async function get(id: string): Promise<Memory | null> {
    const { data, error } = await readMemories().eq("id", id).maybeSingle();
    if (error) throw error;
    return data && toMemory(data);
  }

  async function getSaved(id: string): Promise<Memory> {
    const memory = await get(id);
    if (!memory) throw new ConflictError();
    return memory;
  }

  /** An update that matches no row is not an error for Postgres, but nothing was saved. */
  async function updateMemory(id: string, values: TablesUpdate<"memories">) {
    const { data, error } = await client
      .from("memories")
      .update({ ...values, edited_at: now() })
      .eq("id", id)
      .select("id");
    if (error) throw error;
    if (data.length === 0) throw new ConflictError();
  }

  /** The id of each tag by its lower-case name, creating the ones that are missing. */
  async function tagIds(names: string[], isRetry = false): Promise<string[]> {
    if (names.length === 0) return [];
    const { data, error } = await client.from("tags").select("id, name").is("deleted_at", null);
    if (error) throw error;
    const known = new Map(data.map((tag) => [tag.name.toLowerCase(), tag.id]));
    const missing = names.filter((name) => !known.has(name.toLowerCase()));
    if (missing.length > 0) {
      const added = await client
        .from("tags")
        .insert(missing.map((name) => ({ name })))
        .select("id, name");
      // Another tab created one of them a moment ago, so read them again.
      if (added.error?.code === UNIQUE_VIOLATION && !isRetry) return tagIds(names, true);
      if (added.error) throw added.error;
      for (const tag of added.data) known.set(tag.name.toLowerCase(), tag.id);
    }
    return names.flatMap((name) => known.get(name.toLowerCase()) ?? []);
  }

  async function setTags(memoryId: string, names: string[]) {
    const wanted = await tagIds(cleanTags(names));
    const { data, error } = await client
      .from("memory_tags")
      .select("tag_id")
      .eq("memory_id", memoryId)
      .is("deleted_at", null);
    if (error) throw error;
    const current = data.map((link) => link.tag_id);
    const link = (tag_id: string, deleted_at: string | null) => ({
      memory_id: memoryId,
      tag_id,
      deleted_at,
      edited_at: now(),
    });
    const changes = [
      ...wanted.filter((id) => !current.includes(id)).map((id) => link(id, null)),
      ...current.filter((id) => !wanted.includes(id)).map((id) => link(id, now())),
    ];
    if (changes.length === 0) return;
    const saved = await client.from("memory_tags").upsert(changes);
    if (saved.error) throw saved.error;
  }

  async function userId(): Promise<string> {
    const { data, error } = await client.auth.getClaims();
    if (error) throw error;
    if (!data) throw new Error("Not signed in.");
    return data.claims.sub;
  }

  const files = client.storage.from(ATTACHMENTS_BUCKET);

  async function paths(memoryId: string, id: string, extension: string) {
    const ids = { userId: await userId(), memoryId, extension };
    return {
      original: attachmentPath({ ...ids, attachmentId: id }),
      preview: attachmentPath({ ...ids, attachmentId: `${id}-preview`, extension: "webp" }),
    };
  }

  // The file goes first. If the connection drops halfway, no memory is left
  // pointing at a photograph that never arrived.
  async function recordFile(row: {
    id: string;
    memory_id: string;
    file_name: string;
    file_type: string;
    file_size: number;
    file_path: string;
    preview_path: string | null;
  }) {
    const { error } = await client
      .from("attachments")
      .upsert({ ...row, uploaded_at: now(), edited_at: now() });
    if (error) throw error;
  }

  return {
    get,

    async list() {
      const memories: Memory[] = [];
      for (;;) {
        const { data, error } = await readMemories()
          .order("start_date", { ascending: false })
          .order("id")
          .range(memories.length, memories.length + PAGE_SIZE - 1);
        if (error) throw error;
        memories.push(...data.map(toMemory));
        if (data.length < PAGE_SIZE) return memories;
      }
    },

    async create(id, input, tags) {
      const { error } = await client
        .from("memories")
        .upsert({ ...toMemoryInsert(id, input), edited_at: now() });
      if (error) throw error;
      await setTags(id, tags);
      return getSaved(id);
    },

    async update(id, input, tags, baseRevision) {
      const { data, error } = await client
        .from("memories")
        .update({ ...toMemoryInsert(id, input), edited_at: now() })
        .eq("id", id)
        .eq("revision", baseRevision)
        .is("deleted_at", null)
        .select("id");
      if (error) throw error;
      if (data.length === 0) throw new ConflictError();
      await setTags(id, tags);
      return getSaved(id);
    },

    async patch(id, changes) {
      await updateMemory(id, {
        ...(changes.startDate !== undefined && { start_date: changes.startDate }),
        ...(changes.endDate !== undefined && { end_date: changes.endDate }),
        ...(changes.isFavorite !== undefined && { is_favorite: changes.isFavorite }),
        ...(changes.metadata !== undefined && {
          metadata: changes.metadata as TablesUpdate<"memories">["metadata"],
        }),
      });
    },

    remove: (id) => updateMemory(id, { deleted_at: now() }),
    restore: (id) => updateMemory(id, { deleted_at: null }),

    async duplicate(memory, newId) {
      await this.create(newId, memory, memory.tags);
      for (const file of memory.attachments) {
        const id = crypto.randomUUID();
        const target = await paths(newId, id, file.path.split(".").at(-1) ?? "");
        const copied = await files.copy(file.path, target.original);
        if (copied.error) throw copied.error;
        if (file.previewPath) {
          const preview = await files.copy(file.previewPath, target.preview);
          if (preview.error) throw preview.error;
        }
        await recordFile({
          id,
          memory_id: newId,
          file_name: file.fileName,
          file_type: file.fileType,
          file_size: file.fileSize,
          file_path: target.original,
          preview_path: file.previewPath && target.preview,
        });
      }
    },

    async addFile(memoryId, { id, name, data, preview }) {
      const target = await paths(memoryId, id, name.split(".").at(-1) ?? "");
      const uploads = await Promise.all([
        files.upload(target.original, data, { contentType: data.type, upsert: true }),
        preview &&
          files.upload(target.preview, preview, { contentType: preview.type, upsert: true }),
      ]);
      for (const upload of uploads) if (upload?.error) throw upload.error;
      await recordFile({
        id,
        memory_id: memoryId,
        file_name: name.slice(-255),
        file_type: data.type,
        file_size: data.size,
        file_path: target.original,
        preview_path: preview && target.preview,
      });
    },

    async removeFile(file) {
      const { error } = await client
        .from("attachments")
        .update({ deleted_at: now(), edited_at: now() })
        .eq("id", file.id);
      if (error) throw error;
      const removed = await files.remove(
        [file.path, file.previewPath].filter((path) => path !== null),
      );
      if (removed.error) throw removed.error;
    },

    async listCollections() {
      const { data, error } = await client
        .from("categories")
        .select("id, name")
        .is("deleted_at", null)
        .order("name");
      if (error) throw error;
      return data;
    },

    async saveCollection({ id, name }) {
      const { error } = await client.from("categories").upsert({ id, name, edited_at: now() });
      if (error?.code === UNIQUE_VIOLATION) {
        throw new Error("You already have a collection with that name.");
      }
      if (error) throw error;
    },

    async removeCollection(id) {
      const emptied = await client
        .from("memories")
        .update({ category_id: null, edited_at: now() })
        .eq("category_id", id);
      if (emptied.error) throw emptied.error;
      const { error } = await client
        .from("categories")
        .update({ deleted_at: now(), edited_at: now() })
        .eq("id", id);
      if (error) throw error;
    },
  };
}
