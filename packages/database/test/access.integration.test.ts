import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ATTACHMENTS_BUCKET, attachmentPath } from "../src";
import { admin, anonymous, createUser, type TestUser } from "./helpers";

const TABLES = [
  "profiles",
  "categories",
  "tags",
  "memories",
  "attachments",
  "memory_tags",
  "sync_metadata",
] as const;

let alice: TestUser;
let bob: TestUser;
const ids = {
  memory: randomUUID(),
  category: randomUUID(),
  tag: randomUUID(),
  attachment: randomUUID(),
};
const png = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" });
let filePath: string;

beforeAll(async () => {
  [alice, bob] = await Promise.all([createUser(), createUser()]);
  filePath = attachmentPath({
    userId: alice.id,
    memoryId: ids.memory,
    attachmentId: ids.attachment,
    extension: "png",
  });
  const db = alice.client;
  // One row in every table, so "Bob sees nothing" cannot pass because a table is empty.
  const steps = [
    () => db.from("categories").insert({ id: ids.category, name: "Travel" }),
    () => db.from("tags").insert({ id: ids.tag, name: "sea" }),
    () =>
      db.from("memories").insert({
        id: ids.memory,
        title: "Private",
        start_date: "2004-03-14",
        category_id: ids.category,
      }),
    () => db.from("memory_tags").insert({ memory_id: ids.memory, tag_id: ids.tag }),
    () =>
      db.from("attachments").insert({
        id: ids.attachment,
        memory_id: ids.memory,
        file_name: "a.png",
        file_path: filePath,
        file_type: "image/png",
        file_size: 4,
      }),
    () => db.from("sync_metadata").insert({ device_id: randomUUID() }),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
  const upload = await db.storage.from(ATTACHMENTS_BUCKET).upload(filePath, png);
  if (upload.error) throw upload.error;
});

afterAll(async () => {
  await admin.storage.from(ATTACHMENTS_BUCKET).remove([filePath]);
  await Promise.all([alice?.remove(), bob?.remove()]);
});

describe.each(TABLES)("%s", (table) => {
  it("is readable by its owner only", async () => {
    const mine = await alice.client.from(table).select("*");
    expect(mine.error).toBeNull();
    expect(mine.data).toHaveLength(1);

    const theirs = await bob.client.from(table).select("*");
    expect(theirs.error).toBeNull();
    expect(JSON.stringify(theirs.data)).not.toContain(alice.id);
  });

  it("is closed to visitors who are not signed in", async () => {
    const { data, error } = await anonymous.from(table).select("*");
    expect(error?.code).toBe("42501");
    expect(data).toBeNull();
  });
});

describe("writing to someone else's archive", () => {
  it("cannot edit their memory", async () => {
    const { data } = await bob.client
      .from("memories")
      .update({ title: "changed" })
      .eq("id", ids.memory)
      .select();
    expect(data).toEqual([]);
    const check = await alice.client.from("memories").select("title").single();
    expect(check.data?.title).toBe("Private");
  });

  it("cannot create a memory in their name", async () => {
    const { error } = await bob.client
      .from("memories")
      .insert({ user_id: alice.id, start_date: "2020-01-01" });
    expect(error?.code).toBe("42501");
  });

  it("cannot give a memory away", async () => {
    const id = randomUUID();
    await bob.client.from("memories").insert({ id, start_date: "2020-01-01" });
    await bob.client.from("memories").update({ user_id: alice.id }).eq("id", id);
    const { data } = await admin.from("memories").select("user_id").eq("id", id).single();
    expect(data?.user_id).toBe(bob.id);
  });

  it("cannot attach to their memory or use their category and tags", async () => {
    const own = randomUUID();
    await bob.client.from("memories").insert({ id: own, start_date: "2020-01-01" });
    const id = randomUUID();
    const results = await Promise.all([
      bob.client.from("attachments").insert({
        id,
        memory_id: ids.memory,
        file_name: "b.png",
        file_path: `${bob.id}/${ids.memory}/${id}.png`,
        file_type: "image/png",
        file_size: 4,
      }),
      bob.client.from("memories").insert({ start_date: "2020-01-01", category_id: ids.category }),
      bob.client.from("memory_tags").insert({ memory_id: own, tag_id: ids.tag }),
    ]);
    expect(results.map((r) => r.error?.code)).toEqual(["23503", "23503", "23503"]);
  });

  it("cannot edit their profile", async () => {
    const { data } = await bob.client
      .from("profiles")
      .update({ full_name: "changed" })
      .eq("id", alice.id)
      .select();
    expect(data).toEqual([]);
  });
});

describe("files", () => {
  const bucket = (user: TestUser) => user.client.storage.from(ATTACHMENTS_BUCKET);

  it("can be read by their owner", async () => {
    const { data, error } = await bucket(alice).download(filePath);
    expect(error).toBeNull();
    expect(data?.size).toBe(4);
  });

  it("cannot be read, listed, signed or removed by anyone else", async () => {
    expect((await bucket(bob).download(filePath)).error).not.toBeNull();
    expect((await bucket(bob).createSignedUrl(filePath, 60)).error).not.toBeNull();
    expect((await bucket(bob).list(`${alice.id}/${ids.memory}`)).data).toEqual([]);
    await bucket(bob).remove([filePath]);
    expect((await bucket(alice).download(filePath)).error).toBeNull();

    const publicUrl = bucket(alice).getPublicUrl(filePath).data.publicUrl;
    expect((await fetch(publicUrl)).ok).toBe(false);
  });

  it("cannot be uploaded into someone else's folder", async () => {
    const { error } = await bucket(bob).upload(`${alice.id}/${ids.memory}/x.png`, png);
    expect(error).not.toBeNull();
  });

  it("must be photographs or videos", async () => {
    const html = new Blob(["<script></script>"], { type: "text/html" });
    const { error } = await bucket(alice).upload(`${alice.id}/${ids.memory}/x.html`, html);
    expect(error).not.toBeNull();
  });
});
