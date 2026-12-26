import { DatabaseSync } from "node:sqlite";
import { memoryInputSchema } from "@lifeline/shared";
import {
  createLocalRepository,
  type FileStore,
  LocalStore,
  type Remote,
  type SqlDatabase,
  SyncEngine,
} from "../src";

/** The same interface as on a phone, on Node's own SQLite. */
export function nodeDatabase(path = ":memory:"): SqlDatabase {
  const db = new DatabaseSync(path);
  return {
    async select<T>(sql: string, params: (string | number | null)[] = []) {
      return db.prepare(sql).all(...params) as T[];
    },
    async batch(statements) {
      db.exec("begin");
      try {
        for (const { sql, params = [] } of statements) db.prepare(sql).run(...params);
        db.exec("commit");
      } catch (error) {
        db.exec("rollback");
        throw error;
      }
    },
  };
}

export function memoryFiles(): FileStore & { all: Map<string, Uint8Array> } {
  const all = new Map<string, Uint8Array>();
  const read = (path: string) => {
    const data = all.get(path);
    if (!data) throw new Error(`No file ${path}`);
    return data;
  };
  return {
    all,
    read: async (path) => read(path),
    write: async (path, data) => void all.set(path, data),
    copy: async (from, to) => void all.set(to, read(from)),
    remove: async (path) => void all.delete(path),
  };
}

export async function createDevice(
  remote: Remote,
  { keepOriginals = true, db = nodeDatabase(), files = memoryFiles() } = {},
) {
  const store = await LocalStore.open(db);
  const engine = new SyncEngine({ store, files, remote, deviceName: "Test", keepOriginals });
  const memories = createLocalRepository(store, files, (path) => engine.fetchFile(path));
  return {
    db,
    store,
    files,
    engine,
    memories,
    sync: () => engine.sync(),
    async add(fields: object = {}, tags: string[] = []) {
      const input = memoryInputSchema.parse({ startDate: "2020-05-01", title: "A", ...fields });
      return memories.create(crypto.randomUUID(), input, tags);
    },
    async edit(id: string, fields: object, tags?: string[]) {
      const memory = await memories.get(id);
      if (!memory) throw new Error(`No memory ${id}`);
      const input = memoryInputSchema.parse({ ...memory, ...fields });
      return memories.update(id, input, tags ?? memory.tags, memory.revision);
    },
  };
}

export type Device = Awaited<ReturnType<typeof createDevice>>;

/** What a person would see, without anything that is only about this device. */
export async function view({ memories }: Device) {
  const collections = await memories.listCollections();
  return {
    collections: collections.map(({ name }) => name),
    memories: (await memories.list()).map((memory) => ({
      id: memory.id,
      title: memory.title,
      description: memory.description,
      start: memory.startDate,
      end: memory.endDate,
      favorite: memory.isFavorite,
      tags: memory.tags,
      collection: collections.find(({ id }) => id === memory.categoryId)?.name ?? null,
      files: memory.attachments.map(({ path }) => path).sort(),
    })),
  };
}

export const photo = (text = "original") => ({
  id: crypto.randomUUID() as string,
  name: "peak.JPG",
  data: new Blob([text], { type: "image/jpeg" }),
  preview: new Blob([`small ${text}`], { type: "image/webp" }),
});
