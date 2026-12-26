import { type Kind, type Remote, RemoteError, type RowData, rowId, type ServerRow } from "../src";

/**
 * One account on a server with the same rules as the migrations: revisions,
 * unique names and references. It can lose the connection at any request, both
 * before the server acts and after, when only the answer is lost.
 */
export class FakeServer {
  readonly rows = new Map<string, ServerRow>();
  readonly files = new Map<string, Uint8Array>();
  profile = { full_name: "Nour", birthday: null as string | null };
  revision = 0;
  requests = 0;
  /** Decides what happens to a request. */
  fail: (request: number) => "before" | "after" | undefined = () => undefined;
  refuse: (row: Record<string, unknown>) => boolean = () => false;

  private key = (kind: Kind, id: string) => `${kind}/${id}`;

  private async request<T>(act: () => T): Promise<T> {
    // Lets other work on the device happen in between, as a real request does.
    await new Promise((resolve) => setImmediate(resolve));
    const outcome = this.fail(++this.requests);
    if (outcome === "before") throw new RemoteError("unreachable", "No connection");
    const result = structuredClone(act());
    if (outcome === "after") throw new RemoteError("unreachable", "Connection lost");
    return result;
  }

  private check(kind: Kind, row: RowData) {
    const values = row as unknown as Record<string, unknown>;
    if (this.refuse(values)) throw new RemoteError("refused", "Not allowed");
    if ((kind === "tags" || kind === "categories") && !row.deleted_at) {
      for (const [key, other] of this.rows) {
        const taken = other as ServerRow<"tags">;
        if (
          key.startsWith(`${kind}/`) &&
          key !== this.key(kind, rowId(kind, values)) &&
          !taken.deleted_at &&
          taken.name.toLowerCase() === String(values.name).toLowerCase()
        ) {
          throw new RemoteError("duplicate", "Name taken");
        }
      }
    }
    const references: [Kind, unknown][] = [
      ["memories", values.memory_id],
      ["tags", values.tag_id],
      ["categories", values.category_id],
    ];
    for (const [parent, id] of references) {
      if (id && !this.rows.has(this.key(parent, String(id)))) {
        throw new RemoteError("not-yet", `Missing ${parent}`);
      }
    }
  }

  private save(kind: Kind, row: RowData): ServerRow {
    const saved = structuredClone({ ...row, revision: ++this.revision }) as ServerRow;
    this.rows.set(this.key(kind, rowId(kind, row as unknown as Record<string, unknown>)), saved);
    return saved;
  }

  readonly remote: Remote = {
    userId: async () => "user-1",
    pull: <K extends Kind>(kind: K, after: number, limit: number) =>
      this.request(() =>
        [...this.rows]
          .filter(([key, row]) => key.startsWith(`${kind}/`) && row.revision > after)
          .map(([, row]) => row as ServerRow<K>)
          .sort((a, b) => a.revision - b.revision)
          .slice(0, limit),
      ),
    get: <K extends Kind>(kind: K, id: string) =>
      this.request(() => (this.rows.get(this.key(kind, id)) as ServerRow<K>) ?? null),
    insert: <K extends Kind>(kind: K, rows: RowData<K>[]) =>
      this.request(() => {
        const ids = rows.map((row) => rowId(kind, row as unknown as Record<string, unknown>));
        const added = rows.filter((_, i) => !this.rows.has(this.key(kind, ids[i] ?? "")));
        // One statement: if a single row is wrong, none are added.
        for (const row of added) this.check(kind, row);
        for (const row of added) this.save(kind, row);
        return ids.map((id) => this.rows.get(this.key(kind, id)) as ServerRow<K>);
      }),
    update: <K extends Kind>(kind: K, id: string, data: RowData<K>, revision: number) =>
      this.request(() => {
        if (this.rows.get(this.key(kind, id))?.revision !== revision) return null;
        this.check(kind, data);
        return this.save(kind, data) as ServerRow<K>;
      }),
    findByName: (kind, name) =>
      this.request(() => {
        for (const [key, row] of this.rows) {
          const named = row as ServerRow<"tags">;
          if (!key.startsWith(`${kind}/`) || named.deleted_at) continue;
          if (named.name.toLowerCase() === name.toLowerCase()) return { id: named.id };
        }
        return null;
      }),
    upload: (path, data) => this.request(() => void this.files.set(path, data)),
    download: (path) => this.request(() => this.files.get(path) ?? null),
    removeFiles: (paths) =>
      this.request(() => {
        for (const path of paths) this.files.delete(path);
      }),
    getProfile: () => this.request(() => this.profile),
    saveProfile: (profile) =>
      this.request(() => {
        this.profile = profile;
      }),
    reportSync: () => this.request(() => undefined),
  };

  of<K extends Kind>(kind: K): ServerRow<K>[] {
    return [...this.rows]
      .filter(([key]) => key.startsWith(`${kind}/`))
      .map(([, row]) => row as ServerRow<K>);
  }
}
