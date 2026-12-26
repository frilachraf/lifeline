import {
  type ByteSource,
  collectionNameSchema,
  fileProblem,
  type LocalDate,
  localDateSchema,
  MEMORY_TYPES,
  memoryInputSchema,
  readZip,
  ZipError,
  ZipWriter,
} from "@lifeline/shared";
import { z } from "zod";
import type { MemoryRepository } from "./repository";

const CONTENTS = "archive.json";
/** Remembers which backed-up memory this one came from, so restoring twice adds nothing. */
const ORIGIN = "restoredFrom";

const fileSchema = z.object({
  name: z.string().min(1).max(255),
  type: z.string(),
  path: z.string(),
  preview: z.string().nullable(),
});
const memorySchema = z.object({
  id: z.uuid(),
  title: z.string(),
  description: z.string(),
  type: z.enum(MEMORY_TYPES),
  startDate: localDateSchema,
  endDate: localDateSchema.nullable(),
  datePrecision: z.enum(["day", "month", "year"]),
  isFavorite: z.boolean(),
  metadata: z.record(z.string(), z.unknown()),
  collection: collectionNameSchema.nullable(),
  tags: z.array(z.string()),
  files: z.array(fileSchema),
});
const contentsSchema = z.object({
  format: z.literal("lifeline"),
  version: z.literal(1),
  exportedAt: z.string(),
  profile: z.object({ fullName: z.string(), birthday: localDateSchema.nullable() }),
  collections: z.array(collectionNameSchema),
  memories: z.array(memorySchema),
});
type Contents = z.infer<typeof contentsSchema>;

export interface BackupProgress {
  done: number;
  total: number;
}

/**
 * Writes everything into one ZIP file: the words as JSON that any program can
 * read, and the original photographs and videos. A file that cannot be read
 * now stops the backup, because an incomplete one would look complete.
 */
export async function writeBackup({
  repository,
  profile,
  readFile,
  sink,
  onProgress = () => {},
}: {
  repository: MemoryRepository;
  profile: { fullName: string; birthday: LocalDate | null };
  readFile: (path: string) => Promise<Uint8Array>;
  sink: (chunk: Uint8Array) => Promise<void> | void;
  onProgress?: (progress: BackupProgress) => void;
}): Promise<{ memories: number; files: number }> {
  const [memories, collections] = await Promise.all([
    repository.list(),
    repository.listCollections(),
  ]);
  const names = new Map(collections.map(({ id, name }) => [id, name]));
  const files: { from: string; to: string }[] = [];
  const contents: Contents = {
    format: "lifeline",
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: { fullName: profile.fullName, birthday: profile.birthday },
    collections: collections.map(({ name }) => name),
    memories: memories.map((memory) => ({
      id: memory.id,
      title: memory.title,
      description: memory.description,
      type: memory.type,
      startDate: memory.startDate,
      endDate: memory.endDate,
      datePrecision: memory.datePrecision,
      isFavorite: memory.isFavorite,
      metadata: memory.metadata,
      collection: (memory.categoryId && names.get(memory.categoryId)) || null,
      tags: memory.tags,
      files: memory.attachments.map((file) => {
        const base = `${memory.startDate}/${file.id}`;
        const path = `files/${base}.${extensionOf(file.path)}`;
        const preview = file.previewPath && `previews/${base}.${extensionOf(file.previewPath)}`;
        files.push({ from: file.path, to: path });
        if (file.previewPath && preview) files.push({ from: file.previewPath, to: preview });
        return { name: file.fileName, type: file.fileType, path, preview };
      }),
    })),
  };

  const zip = new ZipWriter(sink);
  await zip.add(CONTENTS, new TextEncoder().encode(JSON.stringify(contents, null, 2)));
  for (const [index, { from, to }] of files.entries()) {
    onProgress({ done: index, total: files.length });
    await zip.add(to, await readFile(from));
  }
  await zip.finish();
  return {
    memories: memories.length,
    files: memories.reduce((sum, { attachments }) => sum + attachments.length, 0),
  };
}

const extensionOf = (path: string) => path.split(".").at(-1) ?? "bin";

export interface RestoredFile {
  id: string;
  name: string;
  type: string;
  data: Uint8Array;
  preview: Uint8Array | null;
}

/**
 * Adds what is in a backup and not in the archive. Nothing that is already
 * there is changed. If it is interrupted, restoring again continues.
 */
export async function restoreBackup({
  source,
  repository,
  addFile,
  onProgress = () => {},
}: {
  source: ByteSource;
  repository: MemoryRepository;
  addFile: (memoryId: string, file: RestoredFile) => Promise<void>;
  onProgress?: (progress: BackupProgress) => void;
}): Promise<{
  added: number;
  skipped: number;
  profile: { fullName: string; birthday: LocalDate | null };
}> {
  const zip = await readZip(source);
  const contents = await readContents(zip.get(CONTENTS));
  const read = async (path: string) => {
    const file = zip.get(path);
    if (!file) throw new ZipError();
    return file.read();
  };

  const existing = await repository.list();
  const known = new Map(existing.map((memory) => [memory.id, memory]));
  const restored = new Map(existing.map((memory) => [memory.metadata[ORIGIN], memory]));

  const collections = new Map(
    (await repository.listCollections()).map(({ id, name }) => [name.toLowerCase(), id]),
  );
  for (const name of contents.collections) {
    if (collections.has(name.toLowerCase())) continue;
    const id = crypto.randomUUID();
    await repository.saveCollection({ id, name });
    collections.set(name.toLowerCase(), id);
  }

  let [added, skipped] = [0, 0];
  for (const [index, saved] of contents.memories.entries()) {
    onProgress({ done: index, total: contents.memories.length });
    const { id, collection, tags, files, ...fields } = saved;
    const earlier = restored.get(id);
    // The original is still here, or an earlier restore finished this one.
    if (known.has(id) || (earlier && earlier.attachments.length >= files.length)) {
      skipped++;
      continue;
    }
    let memoryId = earlier?.id;
    if (!memoryId) {
      memoryId = crypto.randomUUID();
      const input = memoryInputSchema.parse({
        ...fields,
        metadata: { ...fields.metadata, [ORIGIN]: id },
        categoryId: (collection && collections.get(collection.toLowerCase())) || null,
      });
      await repository.create(memoryId, input, tags);
    }
    // Files are added in order, so an interrupted memory has the first few.
    for (const file of files.slice(earlier?.attachments.length ?? 0)) {
      const data = await read(file.path);
      const type = file.type;
      if (fileProblem({ name: file.name, type, size: data.length })) throw new ZipError();
      await addFile(memoryId, {
        id: crypto.randomUUID(),
        name: file.name,
        type,
        data,
        preview: file.preview ? await read(file.preview) : null,
      });
    }
    added++;
  }
  return { added, skipped, profile: contents.profile };
}

async function readContents(file?: { read: () => Promise<Uint8Array> }): Promise<Contents> {
  if (!file) throw new ZipError();
  const text = new TextDecoder().decode(await file.read());
  try {
    return contentsSchema.parse(JSON.parse(text));
  } catch {
    throw new ZipError();
  }
}

export function backupName(date: LocalDate): string {
  return `lifeline-${date}.zip`;
}
