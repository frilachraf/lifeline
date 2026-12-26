import type { SqlDatabase, SqlValue, Statement } from "./ports";
import { type Kind, type RowData, rowId } from "./rows";

const SCHEMA = [
  // Every synced row, as JSON. `base` is the last copy the server is known to
  // have. A row with `queued` set has changes to send, oldest first.
  `create table if not exists rows (
    kind text not null,
    id text not null,
    parent text,
    data text not null,
    is_deleted integer not null default 0,
    base text,
    revision integer not null default 0,
    change integer not null default 1,
    queued integer,
    attempts integer not null default 0,
    retry_at integer not null default 0,
    problem text,
    primary key (kind, id)
  )`,
  "create index if not exists rows_parent on rows (kind, parent)",
  "create index if not exists rows_queue on rows (queued) where queued is not null",
  // What still has to happen to a file: upload, download or remove. `remote`
  // means it is only on the server, `stored` that nothing is left to do.
  `create table if not exists files (
    path text primary key,
    type text not null,
    state text not null,
    attempts integer not null default 0,
    retry_at integer not null default 0,
    problem text
  )`,
  "create index if not exists files_state on files (state)",
  "create table if not exists meta (key text primary key, value text not null)",
  // Words that lost a conflict. Never sent anywhere.
  `create table if not exists history (
    kind text not null,
    row_id text not null,
    field text not null,
    value text not null,
    lost_at text not null
  )`,
];

export type FileState = "upload" | "download" | "remove" | "remote" | "stored";

export interface StoredRow<K extends Kind = Kind> {
  kind: K;
  id: string;
  data: RowData<K>;
  base: RowData<K> | null;
  /** The server's revision of `base`. */
  revision: number;
  /** Goes up whenever the content changes here, by a person or by a sync. */
  change: number;
  queued: number | null;
  attempts: number;
  problem: string | null;
}

export interface StoredFile {
  path: string;
  type: string;
  state: FileState;
  attempts: number;
}

interface RawRow extends Omit<StoredRow, "data" | "base"> {
  data: string;
  base: string | null;
}

const COLUMNS = "kind, id, data, base, revision, change, queued, attempts, problem";

function parse<K extends Kind>(row: RawRow): StoredRow<K> {
  return {
    ...row,
    data: JSON.parse(row.data),
    base: row.base === null ? null : JSON.parse(row.base),
  } as StoredRow<K>;
}

function parentOf(kind: Kind, data: RowData): string | null {
  if (kind === "attachments" || kind === "memory_tags") {
    return (data as RowData<"attachments">).memory_id;
  }
  return kind === "memories" ? (data as RowData<"memories">).category_id : null;
}

/** Changes collected during one step, and then saved together or not at all. */
export class Changes {
  readonly statements: Statement[] = [];
  /** There is something to send. */
  hasQueued = false;
  /** Something that a screen shows is different. */
  hasContent = false;

  run(sql: string, params: SqlValue[] = []) {
    this.statements.push({ sql, params });
  }

  /** A change made by a person: visible at once, and queued for the server. */
  edit<K extends Kind>(kind: K, data: RowData<K>) {
    this.hasQueued = true;
    this.hasContent = true;
    this.run(
      `insert into rows (kind, id, parent, data, is_deleted, queued)
       values (?1, ?2, ?3, ?4, ?5, (select coalesce(max(queued), 0) + 1 from rows))
       on conflict (kind, id) do update set
         parent = ?3, data = ?4, is_deleted = ?5, change = change + 1,
         queued = coalesce(queued, excluded.queued), attempts = 0, retry_at = 0, problem = null`,
      [
        kind,
        rowId(kind, data),
        parentOf(kind, data),
        JSON.stringify(data),
        data.deleted_at ? 1 : 0,
      ],
    );
  }

  /** What the server now has, and what this device shows. They differ after a merge. */
  synced<K extends Kind>(
    kind: K,
    {
      data,
      base,
      revision,
      isContentNew,
    }: {
      data: RowData<K>;
      base: RowData<K>;
      revision: number;
      isContentNew: boolean;
    },
    isQueued: boolean,
  ) {
    this.hasQueued ||= isQueued;
    this.hasContent ||= isContentNew;
    this.run(
      `insert into rows (kind, id, parent, data, is_deleted, base, revision, queued)
       values (?1, ?2, ?3, ?4, ?5, ?6, ?7,
         case when ?8 then (select coalesce(max(queued), 0) + 1 from rows) end)
       on conflict (kind, id) do update set
         parent = ?3, data = ?4, is_deleted = ?5, base = ?6, revision = ?7,
         change = change + ?9, queued = case when ?8 then coalesce(queued, excluded.queued) end,
         attempts = 0, retry_at = 0, problem = null`,
      [
        kind,
        rowId(kind, data),
        parentOf(kind, data),
        JSON.stringify(data),
        data.deleted_at ? 1 : 0,
        JSON.stringify(base),
        revision,
        isQueued ? 1 : 0,
        isContentNew ? 1 : 0,
      ],
    );
  }

  forget(kind: Kind, id: string) {
    this.hasContent = true;
    this.run("delete from rows where kind = ?1 and id = ?2", [kind, id]);
  }

  file(path: string, type: string, state: FileState) {
    this.run(
      `insert into files (path, type, state) values (?1, ?2, ?3)
       on conflict (path) do update set
         state = ?3, attempts = 0, retry_at = 0, problem = null`,
      [path, type, state],
    );
  }

  meta(key: string, value: string) {
    this.hasContent ||= key === "profile";
    this.run("insert or replace into meta (key, value) values (?1, ?2)", [key, value]);
  }

  history(kind: Kind, id: string, field: string, value: string) {
    this.run("insert into history values (?1, ?2, ?3, ?4, ?5)", [
      kind,
      id,
      field,
      value,
      new Date().toISOString(),
    ]);
  }
}

/** The local database. Everything on screen is read from here. */
export class LocalStore {
  private queue: Promise<unknown> = Promise.resolve();
  private listeners = new Set<(changes: Changes) => void>();
  private fileListeners = new Set<(path: string) => void>();

  private constructor(private readonly db: SqlDatabase) {}

  static async open(db: SqlDatabase): Promise<LocalStore> {
    await db.batch(SCHEMA.map((sql) => ({ sql })));
    const store = new LocalStore(db);
    if (!(await store.meta("device_id"))) {
      await store.write((changes) => changes.meta("device_id", crypto.randomUUID()));
    }
    return store;
  }

  /**
   * Reads and then changes, with no other change in between. Reads inside see
   * the database as it was before this step.
   */
  write<T>(step: (changes: Changes) => Promise<T> | T): Promise<T> {
    const run = async () => {
      const changes = new Changes();
      const result = await step(changes);
      if (changes.statements.length > 0) {
        await this.db.batch(changes.statements);
        for (const listener of this.listeners) listener(changes);
      }
      return result;
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => {});
    return next;
  }

  /** Called after every change. */
  subscribe(listener: (changes: Changes) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Called when a file has arrived from the server. */
  subscribeToFiles(listener: (path: string) => void): () => void {
    this.fileListeners.add(listener);
    return () => this.fileListeners.delete(listener);
  }

  fileArrived(path: string) {
    for (const listener of this.fileListeners) listener(path);
  }

  async get<K extends Kind>(kind: K, id: string): Promise<StoredRow<K> | null> {
    const [row] = await this.db.select<RawRow>(
      `select ${COLUMNS} from rows where kind = ?1 and id = ?2`,
      [kind, id],
    );
    return row ? parse<K>(row) : null;
  }

  /** Everything of a kind that is not deleted, or only what belongs to one memory or collection. */
  async all<K extends Kind>(kind: K, parent?: string): Promise<StoredRow<K>[]> {
    const rows = await this.db.select<RawRow>(
      `select ${COLUMNS} from rows
       where kind = ?1 and is_deleted = 0 ${parent === undefined ? "" : "and parent = ?2"}`,
      parent === undefined ? [kind] : [kind, parent],
    );
    return rows.map((row) => parse<K>(row));
  }

  /** Everything that refers to a parent, including deleted rows. */
  async children<K extends Kind>(kind: K, parent: string): Promise<StoredRow<K>[]> {
    const rows = await this.db.select<RawRow>(
      `select ${COLUMNS} from rows where kind = ?1 and parent = ?2`,
      [kind, parent],
    );
    return rows.map((row) => parse<K>(row));
  }

  /** The links of a tag, including deleted ones. */
  async linksOfTag(tagId: string): Promise<StoredRow<"memory_tags">[]> {
    const rows = await this.db.select<RawRow>(
      `select ${COLUMNS} from rows where kind = 'memory_tags' and id like ?1`,
      [`%:${tagId}`],
    );
    return rows.map((row) => parse<"memory_tags">(row));
  }

  /** Changes to send that are due, oldest first. */
  async queued<K extends Kind>(kind: K, now: number, limit: number): Promise<StoredRow<K>[]> {
    const rows = await this.db.select<RawRow>(
      `select ${COLUMNS} from rows
       where kind = ?1 and queued is not null and problem is null and retry_at <= ?2
       order by queued limit ?3`,
      [kind, now, limit],
    );
    return rows.map((row) => parse<K>(row));
  }

  files(state: FileState, now: number): Promise<StoredFile[]> {
    return this.db.select<StoredFile>(
      `select path, type, state, attempts from files
       where state = ?1 and problem is null and retry_at <= ?2 order by rowid`,
      [state, now],
    );
  }

  async file(path: string): Promise<StoredFile | null> {
    const [file] = await this.db.select<StoredFile>(
      "select path, type, state, attempts from files where path = ?1",
      [path],
    );
    return file ?? null;
  }

  async meta(key: string): Promise<string | null> {
    const [row] = await this.db.select<{ value: string }>("select value from meta where key = ?1", [
      key,
    ]);
    return row?.value ?? null;
  }

  history(): Promise<{ kind: Kind; row_id: string; field: string; value: string }[]> {
    return this.db.select("select kind, row_id, field, value from history order by rowid desc");
  }

  /** How much is waiting to be sent, and how much needs the person's attention. */
  async counts(): Promise<{ pending: number; problems: number }> {
    const [row] = await this.db.select<{ pending: number; problems: number }>(
      `select
         (select count(*) from rows where queued is not null and problem is null) +
         (select count(*) from files where state in ('upload', 'remove') and problem is null)
           as pending,
         (select count(*) from rows where problem is not null) +
         (select count(*) from files where problem is not null) as problems`,
    );
    return row ?? { pending: 0, problems: 0 };
  }

  problems(): Promise<{ problem: string }[]> {
    return this.db.select(
      `select distinct problem from rows where problem is not null
       union select problem from files where problem is not null`,
    );
  }

  /** Tries again what was put aside, after the person asks for it. */
  retryProblems(): Promise<void> {
    return this.write((changes) => {
      changes.hasQueued = true;
      for (const table of ["rows", "files"]) {
        changes.run(
          `update ${table} set problem = null, attempts = 0, retry_at = 0
           where problem is not null or attempts > 0`,
        );
      }
    });
  }

  /** Removes the archive from this device. What was synced is still on the server. */
  clear(): Promise<void> {
    return this.write((changes) => {
      changes.hasContent = true;
      for (const table of ["rows", "files", "history"]) changes.run(`delete from ${table}`);
      // The account and its server stay: this is about what is kept here.
      changes.run("delete from meta where key not in ('device_id', 'session', 'server', 'theme')");
    });
  }

  allFiles(): Promise<StoredFile[]> {
    return this.db.select("select path, type, state, attempts from files");
  }
}
