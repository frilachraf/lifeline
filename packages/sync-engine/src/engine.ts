import { differs, merge } from "./merge";
import type { Connectivity, FileStore } from "./ports";
import { type Remote, RemoteError, toRemoteError } from "./remote";
import { KINDS, type Kind, type RowData, rowId, type ServerRow, toData } from "./rows";
import type { Changes, LocalStore, StoredFile, StoredRow } from "./store";

const PULL_SIZE = 500;
const PUSH_SIZE = 100;
/** Changes made while typing or dragging are sent together. */
const SETTLE_MS = 1_500;
const POLL_MS = 60_000;
const FIRST_RETRY_MS = 2_000;
const LAST_RETRY_MS = 5 * 60_000;

export type SyncState =
  | "idle"
  | "syncing"
  /** No connection. Everything is kept here until there is one. */
  | "offline"
  | "signed-out"
  /** This device holds the archive of a different account. */
  | "other-account";

export interface SyncStatus {
  state: SyncState;
  /** Changes that are only on this device so far. */
  pending: number;
  /** Changes the server refused. */
  problems: number;
  lastSyncedAt: string | null;
}

export interface EngineOptions {
  store: LocalStore;
  files: FileStore;
  remote: Remote;
  deviceName: string;
  /** Keep full-size photographs and videos on this device, not only previews. */
  keepOriginals: boolean;
}

/** Waits longer after each failure, and not exactly as long as other devices do. */
export function retryDelay(attempts: number, random = Math.random): number {
  const delay = Math.min(LAST_RETRY_MS, FIRST_RETRY_MS * 2 ** attempts);
  return Math.round(delay * (0.5 + random() / 2));
}

export class SyncEngine {
  private status: SyncStatus = { state: "idle", pending: 0, problems: 0, lastSyncedAt: null };
  private listeners = new Set<() => void>();
  private running: Promise<SyncStatus> | null = null;
  private failures = 0;

  constructor(private readonly options: EngineOptions) {}

  // ---- Status and scheduling ----------------------------------------------

  getStatus = (): SyncStatus => this.status;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private async report(state: SyncState) {
    const { store } = this.options;
    const [counts, lastSyncedAt] = await Promise.all([
      store.counts(),
      store.meta("last_synced_at"),
    ]);
    this.status = { state, ...counts, lastSyncedAt };
    for (const listener of this.listeners) listener();
  }

  /** Syncs now, after changes, when the connection returns, and once a minute. */
  start(connectivity: Connectivity): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isStopped = false;
    const plan = (delay: number) => {
      clearTimeout(timer);
      if (!isStopped) timer = setTimeout(run, delay);
    };
    const run = async () => {
      if (!connectivity.isOnline()) return this.report("offline");
      const { state } = await this.sync();
      plan(state === "offline" ? retryDelay(this.failures) : POLL_MS);
    };
    const stopStore = this.options.store.subscribe(({ hasQueued }) => {
      if (!hasQueued) return;
      void this.report(this.status.state);
      // While the server is out of reach, the retry that is already planned is enough.
      if (this.status.state !== "offline" || !connectivity.isOnline()) plan(SETTLE_MS);
    });
    const stopConnectivity = connectivity.subscribe(() => {
      this.failures = 0;
      plan(connectivity.isOnline() ? 0 : SETTLE_MS);
    });
    plan(0);
    return () => {
      isStopped = true;
      clearTimeout(timer);
      stopStore();
      stopConnectivity();
    };
  }

  /** One full round. A call during a round waits for that round. */
  sync(): Promise<SyncStatus> {
    this.running ??= this.round().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async round(): Promise<SyncStatus> {
    try {
      await this.checkOwner();
      await this.report("syncing");
      await this.syncProfile();
      await this.pull();
      // Words first: a long video should not hold them back.
      await this.push();
      if (await this.uploadFiles()) await this.push();
      await this.removeFiles();
      await this.downloadFiles();
      await this.finish();
      this.failures = 0;
      await this.report("idle");
    } catch (error) {
      const problem = error instanceof RemoteError ? error : toRemoteError(error as Error);
      if (problem.kind === "signed-out") await this.report("signed-out");
      else if (problem.kind === "refused" && problem.message === OTHER_ACCOUNT) {
        await this.report("other-account");
      } else {
        this.failures++;
        await this.report("offline");
      }
    }
    return this.status;
  }

  private async checkOwner() {
    const { store, remote } = this.options;
    const [owner, userId] = [await store.meta("owner"), await remote.userId()];
    if (owner && owner !== userId) throw new RemoteError("refused", OTHER_ACCOUNT);
    // An archive that was started without an account now belongs to this one.
    if (!owner) await store.write((changes) => changes.meta("owner", userId));
  }

  private async finish() {
    const { store, remote, deviceName } = this.options;
    const cursors = await Promise.all(KINDS.map((kind) => store.meta(`cursor:${kind}`)));
    await store.write((changes) => changes.meta("last_synced_at", new Date().toISOString()));
    await remote.reportSync({
      id: (await store.meta("device_id")) ?? "",
      name: deviceName,
      lastRevision: Math.max(0, ...cursors.map(Number)),
    });
  }

  private async syncProfile() {
    const { store, remote } = this.options;
    const theirs = await remote.getProfile();
    const mine = JSON.parse((await store.meta("profile")) ?? "null") as LocalProfile | null;
    if (mine?.isChanged) {
      const merged = {
        full_name: mine.full_name || theirs.full_name,
        birthday: mine.birthday ?? theirs.birthday,
      };
      await remote.saveProfile(merged);
      await store.write(async (changes) => {
        // Changed again while it was being sent? Then it is sent again next time.
        const latest = JSON.parse((await store.meta("profile")) ?? "null");
        if (JSON.stringify(latest) === JSON.stringify(mine)) {
          changes.meta("profile", JSON.stringify(merged));
        }
      });
    } else {
      await store.write(async (changes) => {
        const latest = JSON.parse((await store.meta("profile")) ?? "null") as LocalProfile | null;
        if (!latest?.isChanged && JSON.stringify(latest) !== JSON.stringify(theirs)) {
          changes.meta("profile", JSON.stringify(theirs));
        }
      });
    }
  }

  // ---- Receiving ----------------------------------------------------------

  private async pull() {
    const { store, remote } = this.options;
    for (const kind of KINDS) {
      for (;;) {
        const cursor = Number((await store.meta(`cursor:${kind}`)) ?? 0);
        const rows = await remote.pull(kind, cursor, PULL_SIZE);
        if (rows.length === 0) break;
        // The cursor moves in the same transaction as the rows, so an
        // interruption can repeat a page but never skip one.
        await store.write(async (changes) => {
          for (const row of rows) await this.receive(changes, kind, row);
          changes.meta(`cursor:${kind}`, String(rows.at(-1)?.revision ?? cursor));
        });
        if (rows.length < PULL_SIZE) break;
      }
    }
  }

  /** Takes in the server's copy of a row, merging it with changes that were not sent yet. */
  private async receive<K extends Kind>(changes: Changes, kind: K, row: ServerRow<K>) {
    const { store } = this.options;
    const theirs = toData(kind, row);
    const id = rowId(kind, theirs);
    const mine = await store.get(kind, id);
    if (mine && row.revision <= mine.revision) return;

    let data = theirs;
    if (mine && mine.queued !== null) {
      const merged = merge(kind, mine.base, mine.data, theirs);
      data = merged.data;
      for (const { field, value } of merged.lost) changes.history(kind, id, field, value);
    }
    changes.synced(
      kind,
      {
        data,
        base: theirs,
        revision: row.revision,
        isContentNew: !mine || differs(kind, mine.data, data),
      },
      differs(kind, data, theirs),
    );
    if (kind === "attachments") {
      await this.planFiles(changes, data as RowData<"attachments">);
    }
  }

  private async planFiles(changes: Changes, file: RowData<"attachments">) {
    const { store, keepOriginals } = this.options;
    const plan = async (path: string | null, type: string, isWanted: boolean) => {
      if (!path) return;
      const known = await store.file(path);
      if (file.deleted_at) {
        if (known?.state !== "remove") changes.file(path, type, "remove");
      } else if (!known || known.state === "remove") {
        changes.file(path, type, isWanted ? "download" : "remote");
      }
    };
    // A video without a preview is the only thing there is to show.
    await plan(file.file_path, file.file_type, keepOriginals || !file.preview_path);
    await plan(file.preview_path, "image/webp", true);
  }

  // ---- Sending ------------------------------------------------------------

  private async push() {
    const { store } = this.options;
    for (const kind of KINDS) {
      // Each pass can queue more, for example a merge that must be sent as well.
      for (let pass = 0; pass < 1_000; pass++) {
        const rows = await store.queued(kind, Date.now(), PUSH_SIZE);
        const ready = kind === "attachments" ? await this.withFiles(rows) : rows;
        if (rows.length === 0) break;
        const added = ready.filter((row) => !row.base);
        if (added.length > 0) await this.pushNew(kind, added);
        for (const row of ready) if (row.base) await this.pushEdit(kind, row);
      }
    }
  }

  /** A photograph is announced to other devices only once its files are on the server. */
  private async withFiles(rows: StoredRow[]): Promise<StoredRow[]> {
    const { store } = this.options;
    const ready: StoredRow[] = [];
    for (const row of rows) {
      const { file_path, preview_path, deleted_at } = row.data as RowData<"attachments">;
      const files = await Promise.all(
        [file_path, preview_path].map((path) => (path ? store.file(path) : null)),
      );
      if (deleted_at || files.every((file) => file?.state !== "upload")) ready.push(row);
      else await this.postpone(row, "Its file has not been uploaded yet.");
    }
    return ready;
  }

  private outgoing<K extends Kind>(kind: K, data: RowData<K>): RowData<K> {
    if (kind !== "attachments") return data;
    const file = data as RowData<"attachments">;
    const uploaded_at = file.uploaded_at ?? (file.deleted_at ? null : new Date().toISOString());
    return { ...file, uploaded_at } as unknown as RowData<K>;
  }

  private async pushNew<K extends Kind>(kind: K, rows: StoredRow<K>[]) {
    const { remote } = this.options;
    let saved: ServerRow<K>[];
    try {
      saved = await remote.insert(
        kind,
        rows.map((row) => this.outgoing(kind, row.data)),
      );
    } catch (error) {
      if (rows.length === 1 && rows[0]) return this.handleRefusal(kind, rows[0], error);
      if (error instanceof RemoteError && isForEveryRow(error)) throw error;
      // One of them is the problem. Alone, the others still get through.
      for (const row of rows) await this.pushNew(kind, [row]);
      return;
    }
    const byId = new Map(saved.map((row) => [rowId(kind, row), row]));
    for (const row of rows) {
      const theirs = byId.get(row.id);
      if (theirs) await this.confirm(kind, row, theirs);
      else await this.postpone(row, "The server did not keep it.");
    }
  }

  private async pushEdit<K extends Kind>(kind: K, row: StoredRow<K>) {
    const { remote, store } = this.options;
    try {
      const saved = await remote.update(kind, row.id, this.outgoing(kind, row.data), row.revision);
      if (saved) return await this.confirm(kind, row, saved);
      // Another device was first. Merge with its version, and send the result next pass.
      const theirs = await remote.get(kind, row.id);
      if (!theirs) return await this.postpone(row, "The server no longer has it.");
      await store.write((changes) => this.receive(changes, kind, theirs));
    } catch (error) {
      await this.handleRefusal(kind, row, error);
    }
  }

  /** The server has this row now, though perhaps not with the words that were sent. */
  private async confirm<K extends Kind>(kind: K, sent: StoredRow<K>, saved: ServerRow<K>) {
    const { store } = this.options;
    const theirs = toData(kind, saved);
    await store.write(async (changes) => {
      const mine = await store.get(kind, sent.id);
      if (!mine) return;
      let data = mine.data;
      if (differs(kind, this.outgoing(kind, sent.data), theirs)) {
        // An earlier attempt had arrived after all, and was edited elsewhere since.
        const merged = merge(kind, null, mine.data, theirs);
        data = merged.data;
        for (const { field, value } of merged.lost) changes.history(kind, sent.id, field, value);
      } else if ("uploaded_at" in theirs) {
        data = { ...mine.data, uploaded_at: theirs.uploaded_at };
      }
      // What is here can be newer than what was sent, if the person typed on meanwhile.
      const isDifferent = differs(kind, data, theirs);
      changes.synced(
        kind,
        {
          data: isDifferent ? data : theirs,
          base: theirs,
          revision: saved.revision,
          isContentNew: differs(kind, mine.data, data),
        },
        isDifferent,
      );
    });
  }

  private async handleRefusal(kind: Kind, row: StoredRow, error: unknown) {
    const problem = error instanceof RemoteError ? error : toRemoteError(error as Error);
    if (isForEveryRow(problem)) throw problem;
    if (problem.kind === "duplicate" && (kind === "tags" || kind === "categories")) {
      return this.adoptExisting(kind, row as StoredRow<"tags">);
    }
    if (problem.kind === "not-yet") return this.postpone(row, problem.message);
    await this.options.store.write((changes) =>
      changes.run("update rows set problem = ?3 where kind = ?1 and id = ?2 and change = ?4", [
        kind,
        row.id,
        problem.message,
        row.change,
      ]),
    );
  }

  /** Two devices made the same tag or collection. This one starts using the one on the server. */
  private async adoptExisting(kind: "tags" | "categories", row: StoredRow<"tags" | "categories">) {
    const { remote, store } = this.options;
    const existing = await remote.findByName(kind, row.data.name);
    if (!existing || existing.id === row.id) return this.postpone(row, "The name is in use.");
    const server = await remote.get(kind, existing.id);
    await store.write(async (changes) => {
      const edited_at = new Date().toISOString();
      if (server) await this.receive(changes, kind, server);
      if (kind === "categories") {
        for (const { data } of await store.children("memories", row.id)) {
          changes.edit("memories", { ...data, category_id: existing.id, edited_at });
        }
      } else {
        for (const link of await store.linksOfTag(row.id)) {
          const { memory_id, deleted_at } = link.data;
          const known = await store.get("memory_tags", `${memory_id}:${existing.id}`);
          if (!deleted_at && (!known || known.data.deleted_at)) {
            changes.edit("memory_tags", { ...link.data, tag_id: existing.id, edited_at });
          }
          if (!link.base) changes.forget("memory_tags", link.id);
          else if (!deleted_at) {
            changes.edit("memory_tags", { ...link.data, deleted_at: edited_at, edited_at });
          }
        }
      }
      if (row.base) {
        changes.edit(kind, { ...row.base, deleted_at: edited_at, edited_at } as RowData<
          typeof kind
        >);
      } else changes.forget(kind, row.id);
    });
  }

  private postpone(row: StoredRow, _reason: string) {
    return this.options.store.write((changes) =>
      changes.run(
        "update rows set attempts = attempts + 1, retry_at = ?3 where kind = ?1 and id = ?2",
        [row.kind, row.id, Date.now() + retryDelay(row.attempts)],
      ),
    );
  }

  // ---- Files --------------------------------------------------------------

  /** Whether there was anything to upload. */
  private async uploadFiles(): Promise<boolean> {
    const { files, remote, store } = this.options;
    const waiting = await store.files("upload", Date.now());
    await inParallel(waiting, (file) =>
      this.withFile(file, async () => {
        await remote.upload(file.path, await files.read(file.path), file.type);
        await store.write((changes) => {
          // It may have been removed from the memory while it was being sent.
          changes.run("update files set state = 'stored' where path = ?1 and state = 'upload'", [
            file.path,
          ]);
          // Its row was waiting for this.
          changes.run("update rows set retry_at = 0 where kind = 'attachments' and parent = ?1", [
            file.path.split("/")[0] ?? "",
          ]);
        });
      }),
    );
    return waiting.length > 0;
  }

  private async downloadFiles() {
    const { files, remote, store } = this.options;
    await inParallel(await store.files("download", Date.now()), (file) =>
      this.withFile(file, async () => {
        const data = await remote.download(file.path);
        if (!data) throw new RemoteError("refused", "A photograph is missing on the server.");
        await files.write(file.path, data);
        await store.write((changes) =>
          changes.run("update files set state = 'stored' where path = ?1 and state = 'download'", [
            file.path,
          ]),
        );
        store.fileArrived(file.path);
      }),
    );
  }

  private async removeFiles() {
    const { files, remote, store } = this.options;
    for (const file of await store.files("remove", Date.now())) {
      // Other devices must first hear that it is gone.
      const row = await store.get("attachments", attachmentIdOf(file.path));
      if (row && row.queued !== null) continue;
      await this.withFile(file, async () => {
        await remote.removeFiles([file.path]);
        await files.remove(file.path);
        await store.write((changes) =>
          changes.run("delete from files where path = ?1 and state = 'remove'", [file.path]),
        );
      });
    }
  }

  private async withFile(file: StoredFile, action: () => Promise<void>) {
    try {
      await action();
    } catch (error) {
      if (error instanceof RemoteError && isForEveryRow(error)) throw error;
      const message = error instanceof Error ? error.message : String(error);
      const isFinal =
        file.attempts >= 4 || (error instanceof RemoteError && error.kind === "refused");
      await this.options.store.write((changes) =>
        changes.run(
          `update files set attempts = attempts + 1, retry_at = ?2, problem = ?3 where path = ?1`,
          [file.path, Date.now() + retryDelay(file.attempts), isFinal ? message : null],
        ),
      );
    }
  }

  /** Fetches a full-size file that is only on the server. False when that is not possible now. */
  async fetchFile(path: string): Promise<boolean> {
    const { files, remote, store } = this.options;
    const file = await store.file(path);
    if (!file) return false;
    if (file.state !== "remote" && file.state !== "download") return true;
    try {
      await remote.userId();
      const data = await remote.download(path);
      if (!data) return false;
      await files.write(path, data);
      await store.write((changes) => changes.file(path, file.type, "stored"));
      store.fileArrived(path);
      return true;
    } catch {
      return false;
    }
  }
}

/** The attachment that `{memoryId}/{attachmentId}-preview.webp` belongs to. */
const attachmentIdOf = (path: string) => path.split("/").at(-1)?.slice(0, 36) ?? "";

const OTHER_ACCOUNT = "This device holds the archive of another account.";

export interface LocalProfile {
  full_name: string;
  birthday: string | null;
  /** Set until the server has it. */
  isChanged?: boolean;
}

const TRANSFERS = 4;

/** A few at a time: one is slow with many small previews, and all at once is too much. */
async function inParallel<T>(items: T[], action: (item: T) => Promise<void>) {
  const rest = items.values();
  await Promise.all(
    Array.from({ length: TRANSFERS }, async () => {
      for (const item of rest) await action(item);
    }),
  );
}

/** Errors that say nothing about one row, so the round stops. */
const isForEveryRow = (error: RemoteError) =>
  error.kind === "unreachable" || error.kind === "signed-out";
