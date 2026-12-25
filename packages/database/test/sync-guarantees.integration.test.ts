import { randomUUID } from "node:crypto";
import { memoryInputSchema } from "@lifeline/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { toMemory, toMemoryInsert } from "../src";
import { admin, createUser, type TestUser } from "./helpers";

// What the offline sync design in docs/ARCHITECTURE.md relies on.

let user: TestUser;
beforeAll(async () => {
  user = await createUser();
});
afterAll(async () => {
  await user?.remove();
});

async function insertMemory(values: { start_date?: string; end_date?: string } = {}) {
  const { data, error } = await user.client
    .from("memories")
    .insert({ start_date: "2020-01-01", ...values })
    .select()
    .single();
  if (error) throw new Error(`${error.code} ${error.message}`);
  return data;
}

describe("dates", () => {
  it("come back exactly as they were saved", async () => {
    const input = memoryInputSchema.parse({
      title: "Primary education",
      type: "period",
      startDate: "2010-01-01",
      endDate: "2016-12-31",
      datePrecision: "year",
      metadata: { rotation: -3 },
    });
    const id = randomUUID();
    const { data, error } = await user.client
      .from("memories")
      .insert(toMemoryInsert(id, input))
      .select()
      .single();
    expect(error).toBeNull();
    expect(data && toMemory(data)).toMatchObject({ id, ...input });
  });

  it("cannot end before they start", async () => {
    await expect(insertMemory({ end_date: "2019-12-31" })).rejects.toThrow("23514");
  });
});

describe("revisions", () => {
  it("increase with every change and cannot be set by a client", async () => {
    const first = await insertMemory();
    const { data } = await user.client
      .from("memories")
      .update({ title: "edited", revision: 1 })
      .eq("id", first.id)
      .select()
      .single();
    expect(data?.revision).toBeGreaterThan(first.revision);
  });

  it("are unique when many devices write at once", async () => {
    const rows = await Promise.all(Array.from({ length: 25 }, () => insertMemory()));
    expect(new Set(rows.map((row) => row.revision)).size).toBe(25);
  });

  it("let only one of two competing edits through", async () => {
    const base = await insertMemory();
    const edit = (title: string) =>
      user.client
        .from("memories")
        .update({ title })
        .eq("id", base.id)
        .eq("revision", base.revision)
        .select();
    const results = await Promise.all([edit("phone"), edit("laptop")]);
    expect(results.map((r) => r.data?.length).sort()).toEqual([0, 1]);
  });
});

it("repeating an interrupted upload does not duplicate or overwrite", async () => {
  const id = randomUUID();
  const push = (title: string) =>
    user.client
      .from("memories")
      .upsert(
        { id, title, start_date: "2020-01-01" },
        { onConflict: "id", ignoreDuplicates: true },
      );
  expect((await push("first")).error).toBeNull();
  expect((await push("second")).error).toBeNull();
  const { data } = await user.client.from("memories").select("title").eq("id", id);
  expect(data).toEqual([{ title: "first" }]);
});

it("deletes are tombstones, never real deletes", async () => {
  const { id } = await insertMemory();
  expect((await user.client.from("memories").delete().eq("id", id)).error?.code).toBe("42501");
  const { error } = await user.client
    .from("memories")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id);
  expect(error).toBeNull();
});

it("a tag name can be reused after its tag is deleted", async () => {
  const add = () => user.client.from("tags").insert({ name: "Family" }).select().single();
  const first = await add();
  expect((await add()).error?.code).toBe("23505");
  await user.client
    .from("tags")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", first.data?.id ?? "");
  expect((await add()).error).toBeNull();
});

it("creates a profile on sign-up and removes everything with the account", async () => {
  const person = await createUser();
  const profile = await person.client.from("profiles").select("full_name").single();
  expect(profile.data?.full_name).toBe("Test Person");

  const category = await person.client
    .from("categories")
    .insert({ name: "Home" })
    .select()
    .single();
  const { error } = await person.client
    .from("memories")
    .insert({ start_date: "2020-01-01", category_id: category.data?.id });
  expect(error).toBeNull();

  expect((await person.remove()).error).toBeNull();
  const left = await admin.from("memories").select("id").eq("user_id", person.id);
  expect(left.data).toEqual([]);
});
