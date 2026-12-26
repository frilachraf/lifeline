import { restoreBackup, writeBackup } from "@lifeline/database";
import { type ByteSource, parseLocalDate } from "@lifeline/shared";
import { describe, expect, it } from "vitest";
import { serverSchema } from "../../src";
import { createDevice, photo, view } from "../device";
import { FakeServer } from "../fake-server";

const profile = { fullName: "Nour", birthday: parseLocalDate("2004-03-14") };

type Device = Awaited<ReturnType<typeof createDevice>>;

function sourceOf(data: Uint8Array): ByteSource {
  return { size: data.length, read: async (start, end) => data.slice(start, end) };
}

async function backUp(device: Device) {
  const chunks: Uint8Array[] = [];
  await writeBackup({
    repository: device.memories,
    profile,
    readFile: device.files.read,
    sink: (chunk) => void chunks.push(chunk),
  });
  return new Uint8Array(Buffer.concat(chunks));
}

function restore(device: Device, data: Uint8Array) {
  return restoreBackup({
    source: sourceOf(data),
    repository: device.memories,
    addFile: (memoryId, { data: bytes, preview, ...file }) =>
      device.memories.addFile(memoryId, {
        ...file,
        data: new Blob([new Uint8Array(bytes)], { type: file.type }),
        preview: preview && new Blob([new Uint8Array(preview)]),
      }),
  });
}

/** The same, whatever the ids are. */
async function contentOf(device: Device) {
  const { collections, memories } = await view(device);
  const files = await Promise.all(
    (await device.memories.list()).flatMap(({ attachments }) =>
      attachments.map(async ({ path }) => new TextDecoder().decode(await device.files.read(path))),
    ),
  );
  return {
    collections,
    files: files.sort(),
    memories: memories
      .map(({ id: _, files, ...memory }) => ({ ...memory, files: files.length }))
      .sort((a, b) => a.title.localeCompare(b.title)),
  };
}

async function filled() {
  const device = await createDevice(new FakeServer().remote);
  const collection = { id: crypto.randomUUID(), name: "Été" };
  await device.memories.saveCollection(collection);
  const coast = await device.add(
    { title: "Coast", description: "Two\nlines “quoted”", categoryId: collection.id },
    ["Sea", "日本"],
  );
  await device.memories.addFile(coast.id, photo("one"));
  await device.memories.addFile(coast.id, { ...photo("two"), preview: null });
  await device.add({ title: "Work", type: "period", endDate: "2021-01-01", isFavorite: true });
  return device;
}

describe("backup", () => {
  it("restores everything into an empty archive", async () => {
    const original = await filled();
    const data = await backUp(original);
    const other = await createDevice(new FakeServer().remote);
    expect(await restore(other, data)).toMatchObject({ added: 2, skipped: 0, profile });
    expect(await contentOf(other)).toEqual(await contentOf(original));
  });

  it("adds nothing twice", async () => {
    const original = await filled();
    const data = await backUp(original);
    expect(await restore(original, data)).toMatchObject({ added: 0, skipped: 2 });
    const other = await createDevice(new FakeServer().remote);
    await restore(other, data);
    expect(await restore(other, data)).toMatchObject({ added: 0, skipped: 2 });
  });

  it("continues after an interruption", async () => {
    const data = await backUp(await filled());
    const other = await createDevice(new FakeServer().remote);
    const { write } = other.files;
    let writes = 0;
    other.files.write = async (path, bytes) => {
      if (++writes === 3) throw new Error("Disk full");
      return write(path, bytes);
    };
    await expect(restore(other, data)).rejects.toThrow("Disk full");
    other.files.write = write;
    await restore(other, data);
    expect(await contentOf(other)).toEqual(await contentOf(await filled()));
  });

  it("brings back a memory that was deleted", async () => {
    const original = await filled();
    const data = await backUp(original);
    const [first] = await original.memories.list();
    await original.memories.remove(first?.id ?? "");
    expect(await restore(original, data)).toMatchObject({ added: 1, skipped: 1 });
    expect(await contentOf(original)).toEqual(await contentOf(await filled()));
  });

  it("refuses damaged and unrelated files without changing anything", async () => {
    const data = await backUp(await filled());
    const other = await createDevice(new FakeServer().remote);
    const damaged = data.slice();
    damaged[200] = (damaged[200] ?? 0) ^ 1;
    for (const bad of [new Uint8Array(0), new Uint8Array(500), data.slice(0, 900), damaged]) {
      await expect(restore(other, bad)).rejects.toThrow("Lifeline backup");
    }
    expect((await view(other)).memories).toEqual([]);
  });

  it("stops when a photograph cannot be read", async () => {
    const device = await filled();
    device.files.all.clear();
    await expect(backUp(device)).rejects.toThrow("No file");
  });
});

describe("server address", () => {
  const isAllowed = (url: string, key = "sb_publishable_x") =>
    serverSchema.safeParse({ url, key }).success;

  it("is encrypted, or on the same network", () => {
    for (const url of [
      "https://abc.supabase.co",
      "https://abc.supabase.co/",
      "http://127.0.0.1:54321",
      "http://192.168.1.20:54321",
      "http://my-pc.local:54321",
    ]) {
      expect(isAllowed(url), url).toBe(true);
    }
    for (const url of [
      "http://abc.supabase.co",
      "http://127.0.0.1.evil.example",
      "http://127.0.0.1@evil.example",
      "http://172.32.0.1",
      "ftp://127.0.0.1",
      "abc",
    ]) {
      expect(isAllowed(url), url).toBe(false);
    }
  });

  it("never takes a secret key", () => {
    const legacy = `x.${btoa(JSON.stringify({ role: "service_role" }))}.x`;
    expect(isAllowed("https://a.supabase.co", "sb_secret_abc")).toBe(false);
    expect(isAllowed("https://a.supabase.co", legacy)).toBe(false);
  });
});
