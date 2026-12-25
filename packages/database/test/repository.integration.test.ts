import { randomUUID } from "node:crypto";
import { type Memory, type MemoryInput, memoryInputSchema } from "@lifeline/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ATTACHMENTS_BUCKET, ConflictError, createSupabaseRepository } from "../src";
import { createUser, type TestUser } from "./helpers";

let alice: TestUser;
let bob: TestUser;
let memories: ReturnType<typeof createSupabaseRepository>;

beforeAll(async () => {
  [alice, bob] = await Promise.all([createUser(), createUser()]);
  memories = createSupabaseRepository(alice.client);
});
afterAll(() => Promise.all([alice.remove(), bob.remove()]));

const input = (fields: object = {}): MemoryInput =>
  memoryInputSchema.parse({ startDate: "2017-06-09", title: "Mountains", ...fields });

async function create(fields: object = {}, tags: string[] = []): Promise<Memory> {
  return memories.create(randomUUID(), input(fields), tags);
}

const photo = (id = randomUUID()) => ({
  id,
  name: "peak.JPG",
  data: new Blob(["original"], { type: "image/jpeg" }),
  preview: new Blob(["preview"], { type: "image/webp" }),
});

const stored = async (path: string) =>
  (await alice.client.storage.from(ATTACHMENTS_BUCKET).download(path)).data?.text();

describe("memories", () => {
  it("saving twice with one id keeps one memory, with the latest words", async () => {
    const id = randomUUID();
    await memories.create(id, input({ title: "First try" }), ["Hiking"]);
    await memories.create(id, input({ title: "Second try" }), ["Hiking"]);
    const found = (await memories.list()).filter((memory) => memory.id === id);
    expect(found).toMatchObject([{ title: "Second try", tags: ["Hiking"] }]);
  });

  it("refuses to overwrite an edit made somewhere else", async () => {
    const memory = await create();
    const saved = await memories.update(memory.id, input({ title: "Mine" }), [], memory.revision);
    await expect(
      memories.update(memory.id, input({ title: "Stale" }), [], memory.revision),
    ).rejects.toThrow(ConflictError);
    expect(await memories.get(memory.id)).toMatchObject({ title: "Mine" });
    expect(saved.revision).toBeGreaterThan(memory.revision);
  });

  it("patches only the given fields", async () => {
    const memory = await create({ description: "Quiet", endDate: "2017-06-12" });
    await memories.patch(memory.id, { endDate: null, isFavorite: true });
    expect(await memories.get(memory.id)).toMatchObject({
      title: "Mountains",
      description: "Quiet",
      endDate: null,
      isFavorite: true,
    });
  });

  it("hides a deleted memory and brings it back whole", async () => {
    const memory = await create({}, ["Alps"]);
    await memories.addFile(memory.id, photo());
    await memories.remove(memory.id);
    expect(await memories.get(memory.id)).toBeNull();
    await memories.restore(memory.id);
    const restored = await memories.get(memory.id);
    expect(restored).toMatchObject({ tags: ["Alps"], attachments: [{ fileName: "peak.JPG" }] });
  });

  it("cannot read or change another person’s memory", async () => {
    const memory = await create();
    const theirs = createSupabaseRepository(bob.client);
    expect(await theirs.get(memory.id)).toBeNull();
    await expect(theirs.patch(memory.id, { isFavorite: true })).rejects.toThrow(ConflictError);
    await expect(theirs.remove(memory.id)).rejects.toThrow(ConflictError);
  });
});

describe("tags", () => {
  it("are shared between memories, whatever the capitals", async () => {
    const first = await create({}, ["School trip"]);
    const second = await create({}, ["school TRIP", "Rain"]);
    expect(first.tags).toEqual(["School trip"]);
    expect(second.tags).toEqual(["Rain", "School trip"]);
  });

  it("can be removed and added again", async () => {
    let memory = await create({}, ["One", "Two"]);
    memory = await memories.update(memory.id, input(), ["Two"], memory.revision);
    expect(memory.tags).toEqual(["Two"]);
    memory = await memories.update(memory.id, input(), ["One", "Two"], memory.revision);
    expect(memory.tags).toEqual(["One", "Two"]);
  });

  it("survive two saves creating the same tag at once", async () => {
    const saved = await Promise.all([create({}, ["Race"]), create({}, ["Race"])]);
    expect(saved.map((memory) => memory.tags)).toEqual([["Race"], ["Race"]]);
  });
});

describe("files", () => {
  it("are stored privately, and sending one again does not add a second", async () => {
    const { id } = await create();
    const file = photo();
    await memories.addFile(id, file);
    await memories.addFile(id, file);
    const attachments = (await memories.get(id))?.attachments ?? [];
    expect(attachments).toHaveLength(1);
    const [saved] = attachments;
    expect(await stored(saved?.path ?? "")).toBe("original");
    expect(await stored(saved?.previewPath ?? "")).toBe("preview");
    const theirs = await bob.client.storage.from(ATTACHMENTS_BUCKET).download(saved?.path ?? "");
    expect(theirs.error).toBeTruthy();
  });

  it("are deleted for good when removed", async () => {
    const { id } = await create();
    await memories.addFile(id, photo());
    const [file] = (await memories.get(id))?.attachments ?? [];
    if (!file) throw new Error("No file");
    await memories.removeFile(file);
    expect((await memories.get(id))?.attachments).toEqual([]);
    expect(await stored(file.path)).toBeUndefined();
    expect(await stored(file.previewPath ?? "")).toBeUndefined();
  });

  it("are copied with a duplicate, not shared", async () => {
    const { id } = await create({ title: "Original" }, ["Copy me"]);
    await memories.addFile(id, photo());
    const original = await memories.get(id);
    if (!original) throw new Error("No memory");
    const copyId = randomUUID();
    await memories.duplicate(original, copyId);
    for (const file of original.attachments) await memories.removeFile(file);
    const copy = await memories.get(copyId);
    expect(copy).toMatchObject({ title: "Original", tags: ["Copy me"] });
    expect(await stored(copy?.attachments[0]?.path ?? "")).toBe("original");
  });
});

describe("collections", () => {
  it("keep their memories when removed", async () => {
    const collection = { id: randomUUID(), name: "Summers" };
    await memories.saveCollection(collection);
    await expect(memories.saveCollection({ id: randomUUID(), name: "summers" })).rejects.toThrow(
      "already have a collection",
    );
    await memories.saveCollection({ ...collection, name: "Warm summers" });
    expect(await memories.listCollections()).toContainEqual({
      id: collection.id,
      name: "Warm summers",
    });

    const { id } = await create({ categoryId: collection.id });
    await memories.removeCollection(collection.id);
    expect(await memories.listCollections()).toEqual([]);
    expect(await memories.get(id)).toMatchObject({ categoryId: null });
  });
});
