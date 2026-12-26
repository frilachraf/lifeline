import { randomUUID } from "node:crypto";
import { createSupabaseRepository, type Database } from "@lifeline/database";
import { memoryInputSchema } from "@lifeline/shared";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, expect, inject, it } from "vitest";
import { createUser, type TestUser } from "../../../database/test/helpers";
import { createSupabaseRemote } from "../../src";
import { createDevice, photo, view } from "../device";

// The same engine as in the unit tests, against the real local Supabase.

let user: TestUser;
beforeAll(async () => {
  user = await createUser();
});
afterAll(() => user.remove());

const device = () => createDevice(createSupabaseRemote(user.client));
const input = (fields: object) => memoryInputSchema.parse({ startDate: "2020-05-01", ...fields });

it("carries memories, tags, collections and files between two devices and the web", async () => {
  const [phone, laptop] = [await device(), await device()];
  const web = createSupabaseRepository(user.client);
  const collection = { id: randomUUID(), name: "Summers" };
  await phone.memories.saveCollection(collection);
  const memory = await phone.add(
    {
      title: "Coast",
      categoryId: collection.id,
      metadata: { sticker: "cup" },
      endDate: "2020-05-04",
    },
    ["Sea", "Été"],
  );
  await phone.memories.addFile(memory.id, photo());
  expect(await phone.sync()).toMatchObject({ state: "idle", pending: 0, problems: 0 });

  expect(await laptop.sync()).toMatchObject({ state: "idle", pending: 0, problems: 0 });
  expect(await view(laptop)).toEqual(await view(phone));
  expect(laptop.files.all.size).toBe(2);
  const online = await web.get(memory.id);
  expect(online).toMatchObject({ title: "Coast", tags: ["Été", "Sea"] });
  expect(online?.attachments).toHaveLength(1);

  // Added on the web, changed on the laptop, seen on the phone.
  const fromWeb = await web.create(randomUUID(), input({ title: "Typed online" }), ["Sea"]);
  await web.addFile(fromWeb.id, photo("web"));
  await laptop.sync();
  await laptop.edit(fromWeb.id, { title: "Changed on the laptop" });
  await laptop.sync();
  await phone.sync();
  expect(await view(phone)).toEqual(await view(laptop));
  expect((await web.get(fromWeb.id))?.title).toBe("Changed on the laptop");
  expect(phone.files.all.size).toBe(4);
});

it("merges edits made at the same time on the web and offline", async () => {
  const phone = await device();
  const web = createSupabaseRepository(user.client);
  const memory = await phone.add({ title: "Before", description: "Words" });
  await phone.sync();
  await phone.edit(memory.id, { description: "Better words" }, ["Phone"]);
  await web.patch(memory.id, { isFavorite: true });
  await phone.sync();
  expect(await web.get(memory.id)).toMatchObject({
    description: "Better words",
    isFavorite: true,
    tags: ["Phone"],
  });
  expect((await phone.memories.get(memory.id))?.isFavorite).toBe(true);
});

it("joins a tag that already exists on the server", async () => {
  const [phone, laptop] = [await device(), await device()];
  await phone.add({ title: "p" }, ["Same name"]);
  await laptop.add({ title: "l" }, ["same NAME"]);
  for (const one of [phone, laptop, phone]) {
    expect(await one.sync()).toMatchObject({ state: "idle", pending: 0, problems: 0 });
  }
  expect(await view(laptop)).toEqual(await view(phone));
  const { data } = await user.client.from("tags").select("name").ilike("name", "same name");
  expect(data).toHaveLength(1);
});

it("sends a large archive that was written offline", async () => {
  const phone = await device();
  for (let index = 0; index < 1200; index++) await phone.add({ title: `Offline ${index}` });
  expect(await phone.sync()).toMatchObject({ state: "idle", pending: 0, problems: 0 });
  const laptop = await device();
  await laptop.sync();
  expect((await view(laptop)).memories.length).toBe((await view(phone)).memories.length);
});

it("knows when it is offline and when it is signed out", async () => {
  const { url, publishableKey } = inject("supabase");
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const signedOut = createClient<Database>(url, publishableKey, options);
  const phone = await createDevice(createSupabaseRemote(signedOut));
  await phone.add();
  expect(await phone.sync()).toMatchObject({ state: "signed-out", pending: 1 });

  const { data } = await user.client.auth.getSession();
  const unplugged = createClient<Database>("http://127.0.0.1:9", publishableKey, {
    ...options,
    global: { headers: { Authorization: `Bearer ${data.session?.access_token}` } },
  });
  const remote = createSupabaseRemote(unplugged);
  const laptop = await createDevice({ ...remote, userId: async () => user.id });
  await laptop.add();
  expect(await laptop.sync()).toMatchObject({ state: "offline", pending: 1 });
});
