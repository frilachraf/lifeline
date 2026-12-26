import { parseLocalDate } from "@lifeline/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLocalProfile, retryDelay, saveLocalProfile } from "../../src";
import { createDevice, type Device, memoryFiles, nodeDatabase, photo, view } from "../device";
import { FakeServer } from "../fake-server";

let server: FakeServer;
let phone: Device;
let laptop: Device;

beforeEach(async () => {
  server = new FakeServer();
  phone = await createDevice(server.remote, { keepOriginals: false });
  laptop = await createDevice(server.remote);
});
afterEach(() => vi.useRealTimers());

async function syncAll(...devices: Device[]) {
  // Twice, so that each device also hears what the others sent after it.
  for (let round = 0; round < 2; round++) for (const device of devices) await device.sync();
}

describe("offline", () => {
  it("shows a memory at once and keeps it in the queue until there is a connection", async () => {
    server.fail = () => "before";
    const memory = await phone.add({ title: "On the train" }, ["Travel"]);
    expect((await view(phone)).memories).toMatchObject([
      { title: "On the train", tags: ["Travel"] },
    ]);
    expect(await phone.sync()).toMatchObject({ state: "offline", pending: 3, problems: 0 });

    server.fail = () => undefined;
    expect(await phone.sync()).toMatchObject({ state: "idle", pending: 0 });
    await laptop.sync();
    expect(await view(laptop)).toEqual(await view(phone));
    expect(server.of("memories")).toMatchObject([{ id: memory.id, title: "On the train" }]);
  });

  it("keeps the queue when the app is closed", async () => {
    const db = nodeDatabase();
    const files = memoryFiles();
    const before = await createDevice(server.remote, { db, files });
    const memory = await before.add({ title: "Before closing" });
    await before.memories.addFile(memory.id, photo());

    const after = await createDevice(server.remote, { db, files });
    expect(await after.sync()).toMatchObject({ state: "idle", pending: 0 });
    expect(server.of("memories")).toHaveLength(1);
    expect(server.files.size).toBe(2);
  });

  it("sends several edits of one memory as one", async () => {
    const memory = await phone.add();
    await phone.sync();
    const before = server.of("memories")[0]?.revision ?? 0;
    for (const title of ["B", "C", "D"]) await phone.edit(memory.id, { title });
    await phone.sync();
    expect(server.of("memories")).toMatchObject([{ title: "D", revision: before + 1 }]);
  });
});

describe("interrupted syncs", () => {
  it("never duplicate anything, wherever the connection breaks", async () => {
    // Breaks at the 1st request, then the 2nd, and so on, before and after the server acted.
    for (const when of ["before", "after"] as const) {
      for (let at = 1; at <= 24; at++) {
        server = new FakeServer();
        const device = await createDevice(server.remote);
        const memory = await device.add({ title: "Once" }, ["Tag"]);
        await device.memories.addFile(memory.id, photo());
        server.fail = (request) => (request === at ? when : undefined);
        await device.sync();
        server.fail = () => undefined;
        await device.edit(memory.id, { title: "Twice" });
        expect(await device.sync()).toMatchObject({ state: "idle", pending: 0, problems: 0 });
        expect(server.of("memories")).toMatchObject([{ title: "Twice" }]);
        expect(server.of("tags")).toHaveLength(1);
        expect(server.of("memory_tags")).toHaveLength(1);
        expect(server.of("attachments")).toHaveLength(1);
        expect(server.files.size).toBe(2);
      }
    }
  });

  it("keep another device’s edit when only the answer to an insert was lost", async () => {
    const memory = await phone.add({ title: "From phone" });
    // userId, profile, five pulls, then the insert.
    server.fail = (request) => (request === 7 ? "after" : undefined);
    await phone.sync();
    server.fail = () => undefined;
    expect(server.of("memories")).toHaveLength(1);
    await laptop.sync();
    await new Promise((resolve) => setTimeout(resolve, 5));
    await laptop.edit(memory.id, { title: "Better title" });
    await laptop.sync();
    await syncAll(phone, laptop);
    expect((await view(phone)).memories).toMatchObject([{ title: "Better title" }]);
  });

  it("keep what is typed while a change is being sent", async () => {
    const memory = await phone.add({ title: "Draft" });
    const syncing = phone.sync();
    await phone.edit(memory.id, { title: "Finished" });
    await syncing;
    await phone.sync();
    expect((await view(phone)).memories).toMatchObject([{ title: "Finished" }]);
    expect(server.of("memories")).toMatchObject([{ title: "Finished" }]);
  });
});

describe("conflicts", () => {
  it("merges different fields and keeps the words that lost", async () => {
    const memory = await phone.add({ title: "Trip", description: "First words" });
    await syncAll(phone, laptop);
    await phone.edit(memory.id, { description: "Phone words", isFavorite: true });
    await new Promise((resolve) => setTimeout(resolve, 5));
    await laptop.edit(memory.id, { description: "Laptop words" });
    await syncAll(phone, laptop);
    await phone.sync();
    expect(await view(phone)).toEqual(await view(laptop));
    expect((await view(phone)).memories).toMatchObject([
      { description: "Laptop words", favorite: true },
    ]);
    const kept = [...(await phone.store.history()), ...(await laptop.store.history())];
    expect(kept).toMatchObject([{ field: "description", value: "Phone words" }]);
  });

  it("brings a memory back when it was edited elsewhere after a deletion", async () => {
    const memory = await phone.add({ title: "Keep me" }, ["Tag"]);
    await syncAll(phone, laptop);
    await phone.memories.remove(memory.id);
    await laptop.edit(memory.id, { title: "Still here" });
    await syncAll(phone, laptop);
    for (const device of [phone, laptop]) {
      expect((await view(device)).memories).toMatchObject([{ title: "Still here", tags: ["Tag"] }]);
    }
  });

  it("deletes everywhere, and undoes everywhere", async () => {
    const memory = await phone.add();
    await syncAll(phone, laptop);
    await phone.memories.remove(memory.id);
    await syncAll(phone, laptop);
    expect((await view(laptop)).memories).toEqual([]);
    await laptop.memories.restore(memory.id);
    await syncAll(laptop, phone);
    expect((await view(phone)).memories).toHaveLength(1);
  });

  it("joins tags and collections that two devices made with one name", async () => {
    for (const device of [phone, laptop]) {
      const id = crypto.randomUUID();
      await device.memories.saveCollection({ id, name: "Summers" });
      await device.add({ title: "x", categoryId: id }, ["Family"]);
    }
    await syncAll(phone, laptop);
    expect(await view(phone)).toEqual(await view(laptop));
    const seen = await view(phone);
    expect(seen.collections).toEqual(["Summers"]);
    expect(seen.memories).toHaveLength(2);
    for (const memory of seen.memories) {
      expect(memory).toMatchObject({ tags: ["Family"], collection: "Summers" });
    }
  });

  it("does not save a form over a sync that happened while it was open", async () => {
    const memory = await phone.add();
    await syncAll(phone, laptop);
    const open = await phone.memories.get(memory.id);
    await laptop.edit(memory.id, { title: "New" });
    await syncAll(laptop, phone);
    await expect(
      phone.memories.update(memory.id, { ...memory, title: "Old form" }, [], open?.revision ?? 0),
    ).rejects.toThrow("changed somewhere else");
  });
});

describe("files", () => {
  it("arrive on other devices, with originals only where they are wanted", async () => {
    const memory = await laptop.add();
    await laptop.memories.addFile(memory.id, photo());
    await syncAll(laptop, phone);
    const [file] = (await phone.memories.get(memory.id))?.attachments ?? [];
    if (!file?.previewPath) throw new Error("No preview");
    expect([...phone.files.all.keys()]).toEqual([file.previewPath]);
    expect(await phone.engine.fetchFile(file.path)).toBe(true);
    expect(new TextDecoder().decode(phone.files.all.get(file.path))).toBe("original");
  });

  it("are not announced before they are uploaded", async () => {
    const memory = await phone.add({ title: "With photo" });
    await phone.memories.addFile(memory.id, photo());
    server.remote.upload = async () => {
      throw new TypeError("Upload broke");
    };
    await phone.sync();
    expect(server.of("memories")).toHaveLength(1);
    expect(server.of("attachments")).toHaveLength(0);
  });

  it("disappear everywhere when removed", async () => {
    const memory = await laptop.add();
    await laptop.memories.addFile(memory.id, photo());
    await syncAll(laptop, phone);
    const [file] = (await phone.memories.get(memory.id))?.attachments ?? [];
    if (!file) throw new Error("No file");
    await phone.memories.removeFile(file);
    await syncAll(phone, laptop);
    expect([server.files.size, phone.files.all.size, laptop.files.all.size]).toEqual([0, 0, 0]);
  });

  it("are fetched before a copy is made of them", async () => {
    const memory = await laptop.add();
    await laptop.memories.addFile(memory.id, photo());
    await syncAll(laptop, phone);
    const original = await phone.memories.get(memory.id);
    if (!original) throw new Error("No memory");
    server.fail = () => "before";
    await expect(phone.memories.duplicate(original, crypto.randomUUID())).rejects.toThrow("online");
    expect((await view(phone)).memories).toHaveLength(1);
    server.fail = () => undefined;
    await phone.memories.duplicate(original, crypto.randomUUID());
    await syncAll(phone, laptop);
    expect((await view(laptop)).memories.map(({ files }) => files.length)).toEqual([1, 1]);
  });
});

it("puts a refused change aside, says so, and sends the rest", async () => {
  server.refuse = (row) => row.title === "Bad";
  await phone.add({ title: "Bad" }, ["Tag"]);
  await phone.add({ title: "Good" }, ["Tag"]);
  expect(await phone.sync()).toMatchObject({ state: "idle", problems: 1 });
  expect(server.of("memories")).toMatchObject([{ title: "Good" }]);
  expect(await phone.store.problems()).toEqual([{ problem: "Not allowed" }]);
  server.refuse = () => false;
  await phone.store.retryProblems();
  expect(await phone.sync()).toMatchObject({ pending: 0, problems: 0 });
  expect(server.of("memories")).toHaveLength(2);
});

it("refuses to mix two accounts, until this device is cleared", async () => {
  await phone.add({ title: "Mine" });
  await phone.sync();
  server.remote.userId = async () => "user-2";
  expect((await phone.sync()).state).toBe("other-account");
  await phone.store.clear();
  expect((await phone.sync()).state).toBe("idle");
});

it("keeps the profile the same everywhere", async () => {
  await saveLocalProfile(phone.store, { birthday: parseLocalDate("2004-03-14") });
  await syncAll(phone, laptop);
  expect(server.profile).toEqual({ full_name: "Nour", birthday: "2004-03-14" });
  expect(await getLocalProfile(laptop.store)).toEqual({ fullName: "Nour", birthday: "2004-03-14" });
});

it("sends by itself after a change and when the connection returns", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  let isOnline = false;
  let notify = () => {};
  const stop = phone.engine.start({
    isOnline: () => isOnline,
    subscribe: (onChange) => {
      notify = onChange;
      return () => {};
    },
  });
  await phone.add({ title: "Written in a tunnel" });
  await vi.advanceTimersByTimeAsync(10_000);
  expect(phone.engine.getStatus()).toMatchObject({ state: "offline", pending: 1 });
  isOnline = true;
  notify();
  await vi.waitFor(async () => {
    await vi.advanceTimersByTimeAsync(100);
    expect(server.of("memories")).toHaveLength(1);
  });
  stop();
});

it("waits longer after each failure, up to five minutes", () => {
  expect([0, 1, 5, 50].map((attempts) => retryDelay(attempts, () => 1))).toEqual([
    2_000, 4_000, 64_000, 300_000,
  ]);
});

it("three devices with random edits and a bad connection end up the same", async () => {
  // A small random generator with a seed, so that a failure can be repeated.
  for (let seed = 1; seed <= 25; seed++) {
    let state = seed * 2654435761;
    const random = () => {
      state = (Math.imul(state ^ (state >>> 15), 2246822507) + 0x9e3779b9) | 0;
      return ((state ^ (state >>> 13)) >>> 0) / 2 ** 32;
    };
    const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)] as T;
    server = new FakeServer();
    const devices = await Promise.all([1, 2, 3].map(() => createDevice(server.remote)));
    server.fail = () => (random() < 0.12 ? pick(["before", "after"] as const) : undefined);

    for (let step = 0; step < 60; step++) {
      const device = pick(devices);
      const memories = await device.memories.list();
      const memory = memories.length > 0 ? pick(memories) : null;
      const action = random();
      if (!memory || action < 0.2) await device.add({ title: `m${step}` }, [pick(["a", "b", "B"])]);
      else if (action < 0.35)
        await device.edit(memory.id, { title: `t${step}` }, [pick(["a", "c"])]);
      else if (action < 0.45)
        await device.memories.patch(memory.id, { isFavorite: random() < 0.5 });
      else if (action < 0.52) await device.memories.remove(memory.id);
      else if (action < 0.6) await device.memories.addFile(memory.id, photo(`${step}`));
      else if (action < 0.65 && memory.attachments[0]) {
        await device.memories.removeFile(memory.attachments[0]);
      } else if (action < 0.7) {
        const id = crypto.randomUUID();
        try {
          await device.memories.saveCollection({ id, name: pick(["X", "Y"]) });
          await device.edit(memory.id, { categoryId: id });
        } catch {
          // The name is already used on this device.
        }
      } else if (action < 0.73) {
        const [collection] = await device.memories.listCollections();
        if (collection) await device.memories.removeCollection(collection.id);
      } else await device.sync();
    }

    server.fail = () => undefined;
    for (let round = 0; round < 4; round++) {
      for (const device of devices) {
        await device.store.retryProblems();
        await device.sync();
      }
    }
    const [first, second, third] = await Promise.all(devices.map(view));
    expect(second, `seed ${seed}`).toEqual(first);
    expect(third, `seed ${seed}`).toEqual(first);
    for (const device of devices) {
      expect(await device.store.counts(), `seed ${seed}`).toEqual({ pending: 0, problems: 0 });
      // Every photograph on screen is really there.
      for (const path of first?.memories.flatMap(({ files }) => files) ?? []) {
        expect(device.files.all.has(path), `seed ${seed}: ${path}`).toBe(true);
      }
    }
  }
});
