import {
  ConflictError,
  type MemoryChanges,
  type MemoryRepository,
  toMemoryInsert,
} from "@lifeline/database";
import {
  type Attachment,
  cleanTags,
  type LocalDate,
  type Memory,
  type MemoryInput,
} from "@lifeline/shared";
import type { FileStore } from "./ports";
import type { RowData } from "./rows";
import type { Changes, LocalStore, StoredRow } from "./store";

const now = () => new Date().toISOString();

function toAttachment(row: StoredRow<"attachments">): Attachment {
  const { data } = row;
  return {
    id: data.id,
    memoryId: data.memory_id,
    fileName: data.file_name,
    fileType: data.file_type,
    fileSize: data.file_size,
    path: data.file_path,
    previewPath: data.preview_path,
  };
}

function toMemory(
  { data, change }: StoredRow<"memories">,
  tags: string[],
  attachments: StoredRow<"attachments">[],
): Memory {
  return {
    id: data.id,
    title: data.title,
    description: data.description,
    type: data.memory_type,
    startDate: data.start_date as LocalDate,
    endDate: data.end_date as LocalDate | null,
    datePrecision: data.date_precision,
    categoryId: data.category_id,
    isFavorite: data.is_favorite,
    metadata: (data.metadata ?? {}) as Record<string, unknown>,
    tags: tags.sort((a, b) => a.localeCompare(b)),
    attachments: attachments
      .sort((a, b) => a.data.created_at.localeCompare(b.data.created_at))
      .map(toAttachment),
    // Counts changes on this device, so a form notices a sync that happened under it.
    revision: change,
    createdAt: data.created_at,
    updatedAt: data.edited_at,
  };
}

/** Where files are kept, and what they are called on the server after the owner's folder. */
export function localPath(memoryId: string, attachmentId: string, name: string): string {
  const extension = (name.split(".").at(-1) ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return `${memoryId}/${attachmentId}.${extension || "bin"}`;
}

export const localPreviewPath = (memoryId: string, attachmentId: string) =>
  `${memoryId}/${attachmentId}-preview.webp`;

export interface LocalRepository extends MemoryRepository {
  /** Adds a file that the platform has already put in its place in the file store. */
  recordFile(
    memoryId: string,
    file: { id: string; name: string; type: string; size: number; hasPreview: boolean },
  ): Promise<void>;
}

/** The same operations as the online repository, on the local database. None of them wait for the network. */
export function createLocalRepository(
  store: LocalStore,
  files: FileStore,
  /** Makes sure that a file is on this device. False when it cannot be. */
  fetchFile: (path: string) => Promise<boolean> = async () => true,
): LocalRepository {
  function getLive(id: string) {
    return store.get("memories", id).then((row) => (row && !row.data.deleted_at ? row : null));
  }

  async function editMemory(id: string, fields: Partial<RowData<"memories">>) {
    await store.write(async (changes) => {
      const row = await store.get("memories", id);
      if (!row) throw new ConflictError();
      changes.edit("memories", { ...row.data, ...fields, edited_at: now() });
    });
  }

  async function setTags(changes: Changes, memoryId: string, names: string[]) {
    const known = new Map(
      (await store.all("tags")).map(({ data }) => [data.name.toLowerCase(), data.id]),
    );
    const wanted = cleanTags(names).map((name) => {
      const existing = known.get(name.toLowerCase());
      if (existing) return existing;
      const id = crypto.randomUUID();
      changes.edit("tags", { id, name, created_at: now(), edited_at: now(), deleted_at: null });
      return id;
    });
    const links = new Map(
      (await store.children("memory_tags", memoryId)).map(({ data }) => [data.tag_id, data]),
    );
    for (const tag_id of wanted) {
      const link = links.get(tag_id);
      if (link && !link.deleted_at) continue;
      changes.edit("memory_tags", {
        memory_id: memoryId,
        tag_id,
        created_at: link?.created_at ?? now(),
        edited_at: now(),
        deleted_at: null,
      });
    }
    for (const [tag_id, link] of links) {
      if (link.deleted_at || wanted.includes(tag_id)) continue;
      changes.edit("memory_tags", { ...link, edited_at: now(), deleted_at: now() });
    }
  }

  function fromInput(id: string, input: MemoryInput, createdAt: string): RowData<"memories"> {
    return {
      ...toMemoryInsert(id, input),
      created_at: createdAt,
      edited_at: now(),
      deleted_at: null,
    } as RowData<"memories">;
  }

  async function get(id: string): Promise<Memory | null> {
    const row = await getLive(id);
    if (!row) return null;
    const [attachments, links, tags] = await Promise.all([
      store.all("attachments", id),
      store.all("memory_tags", id),
      store.all("tags"),
    ]);
    const names = new Map(tags.map(({ data }) => [data.id, data.name]));
    return toMemory(
      row,
      links.flatMap(({ data }) => names.get(data.tag_id) ?? []),
      attachments,
    );
  }

  async function getSaved(id: string): Promise<Memory> {
    const memory = await get(id);
    if (!memory) throw new ConflictError();
    return memory;
  }

  async function recordFile(
    memoryId: string,
    file: { id: string; name: string; type: string; size: number; hasPreview: boolean },
  ) {
    await store.write((changes) => {
      const path = localPath(memoryId, file.id, file.name);
      const preview = file.hasPreview ? localPreviewPath(memoryId, file.id) : null;
      changes.file(path, file.type, "upload");
      if (preview) changes.file(preview, "image/webp", "upload");
      changes.edit("attachments", {
        id: file.id,
        memory_id: memoryId,
        file_name: file.name.slice(-255),
        file_type: file.type,
        file_size: file.size,
        file_path: path,
        preview_path: preview,
        uploaded_at: null,
        created_at: now(),
        edited_at: now(),
        deleted_at: null,
      });
    });
  }

  return {
    get,
    recordFile,

    async list() {
      const [memories, attachments, links, tags] = await Promise.all([
        store.all("memories"),
        store.all("attachments"),
        store.all("memory_tags"),
        store.all("tags"),
      ]);
      const names = new Map(tags.map(({ data }) => [data.id, data.name]));
      const tagsOf = new Map<string, string[]>();
      for (const { data } of links) {
        const name = names.get(data.tag_id);
        if (name) tagsOf.set(data.memory_id, [...(tagsOf.get(data.memory_id) ?? []), name]);
      }
      const filesOf = new Map<string, StoredRow<"attachments">[]>();
      for (const row of attachments) {
        filesOf.set(row.data.memory_id, [...(filesOf.get(row.data.memory_id) ?? []), row]);
      }
      return memories
        .map((row) => toMemory(row, tagsOf.get(row.id) ?? [], filesOf.get(row.id) ?? []))
        .sort((a, b) => b.startDate.localeCompare(a.startDate) || a.id.localeCompare(b.id));
    },

    async create(id, input, tags) {
      await store.write(async (changes) => {
        const existing = await store.get("memories", id);
        changes.edit("memories", fromInput(id, input, existing?.data.created_at ?? now()));
        await setTags(changes, id, tags);
      });
      return getSaved(id);
    },

    async update(id, input, tags, baseRevision) {
      await store.write(async (changes) => {
        const row = await getLive(id);
        if (!row || row.change !== baseRevision) throw new ConflictError();
        changes.edit("memories", fromInput(id, input, row.data.created_at));
        await setTags(changes, id, tags);
      });
      return getSaved(id);
    },

    async patch(id, changes: MemoryChanges) {
      await editMemory(id, {
        ...(changes.startDate !== undefined && { start_date: changes.startDate }),
        ...(changes.endDate !== undefined && { end_date: changes.endDate }),
        ...(changes.isFavorite !== undefined && { is_favorite: changes.isFavorite }),
        ...(changes.metadata !== undefined && {
          metadata: changes.metadata as RowData<"memories">["metadata"],
        }),
      });
    },

    remove: (id) => editMemory(id, { deleted_at: now() }),
    restore: (id) => editMemory(id, { deleted_at: null }),

    async duplicate(memory, newId) {
      const paths = memory.attachments.flatMap((file) =>
        [file.path, file.previewPath ?? []].flat(),
      );
      for (const path of paths) {
        if (!(await fetchFile(path))) {
          throw new Error(
            "Its photographs are not on this device yet. Try again when you’re online.",
          );
        }
      }
      await this.create(newId, memory, memory.tags);
      for (const file of memory.attachments) {
        const id = crypto.randomUUID();
        await files.copy(file.path, localPath(newId, id, file.path));
        if (file.previewPath) await files.copy(file.previewPath, localPreviewPath(newId, id));
        await recordFile(newId, {
          id,
          name: file.fileName,
          type: file.fileType,
          size: file.fileSize,
          hasPreview: file.previewPath !== null,
        });
      }
    },

    async addFile(memoryId, { id, name, data, preview }) {
      const bytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());
      await files.write(localPath(memoryId, id, name), await bytes(data));
      if (preview) await files.write(localPreviewPath(memoryId, id), await bytes(preview));
      await recordFile(memoryId, {
        id,
        name,
        type: data.type,
        size: data.size,
        hasPreview: preview !== null,
      });
    },

    async removeFile(file) {
      const paths = [file.path, file.previewPath].filter((path) => path !== null);
      await store.write(async (changes) => {
        const row = await store.get("attachments", file.id);
        if (!row) return;
        changes.edit("attachments", { ...row.data, deleted_at: now(), edited_at: now() });
        // The copy on the server goes after it knows that the photograph was removed.
        for (const path of paths) changes.file(path, file.fileType, "remove");
      });
      await Promise.all(paths.map((path) => files.remove(path)));
    },

    async listCollections() {
      return (await store.all("categories"))
        .map(({ data }) => ({ id: data.id, name: data.name }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },

    async saveCollection({ id, name }) {
      await store.write(async (changes) => {
        const all = await store.all("categories");
        if (
          all.some((row) => row.id !== id && row.data.name.toLowerCase() === name.toLowerCase())
        ) {
          throw new Error("You already have a collection with that name.");
        }
        const existing = await store.get("categories", id);
        changes.edit("categories", {
          id,
          name,
          color: existing?.data.color ?? null,
          icon: existing?.data.icon ?? null,
          created_at: existing?.data.created_at ?? now(),
          edited_at: now(),
          deleted_at: null,
        });
      });
    },

    async removeCollection(id) {
      await store.write(async (changes) => {
        const row = await store.get("categories", id);
        if (!row) return;
        for (const memory of await store.all("memories", id)) {
          changes.edit("memories", { ...memory.data, category_id: null, edited_at: now() });
        }
        changes.edit("categories", { ...row.data, deleted_at: now(), edited_at: now() });
      });
    },
  };
}
