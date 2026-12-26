import { ATTACHMENTS_BUCKET, type Database } from "@lifeline/database";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Kind, RowData, ServerRow } from "./rows";

export type RemoteErrorKind =
  /** No connection, or the server is busy. The whole sync stops and tries again later. */
  | "unreachable"
  /** The session ended. Nothing can be sent until the person signs in. */
  | "signed-out"
  /** Someone already has this name for a tag or collection. */
  | "duplicate"
  /** Something it refers to has not arrived yet. */
  | "not-yet"
  /** The server will never accept this. */
  | "refused";

export class RemoteError extends Error {
  constructor(
    readonly kind: RemoteErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "RemoteError";
  }
}

export interface RemoteProfile {
  full_name: string;
  birthday: string | null;
}

/** The server as the engine sees it. Tests replace it to break at chosen moments. */
export interface Remote {
  userId(): Promise<string>;
  pull<K extends Kind>(kind: K, after: number, limit: number): Promise<ServerRow<K>[]>;
  get<K extends Kind>(kind: K, id: string): Promise<ServerRow<K> | null>;
  /** Adds rows. One that is already there is left alone. Returns what the server has now. */
  insert<K extends Kind>(kind: K, rows: RowData<K>[]): Promise<ServerRow<K>[]>;
  /** Null when the row is no longer at this revision. */
  update<K extends Kind>(
    kind: K,
    id: string,
    data: RowData<K>,
    revision: number,
  ): Promise<ServerRow<K> | null>;
  findByName(kind: "tags" | "categories", name: string): Promise<{ id: string } | null>;
  upload(path: string, data: Uint8Array, type: string): Promise<void>;
  /** Null when the file does not exist. */
  download(path: string): Promise<Uint8Array | null>;
  removeFiles(paths: string[]): Promise<void>;
  getProfile(): Promise<RemoteProfile>;
  saveProfile(profile: RemoteProfile): Promise<void>;
  reportSync(device: { id: string; name: string; lastRevision: number }): Promise<void>;
}

interface ApiError {
  message: string;
  code?: string;
  status?: number | string;
  statusCode?: number | string;
  name?: string;
}

export function toRemoteError(error: ApiError, httpStatus?: number): RemoteError {
  if (error instanceof RemoteError) return error;
  const code = error.code ?? "";
  const status = Number(httpStatus || error.status || error.statusCode || 0);
  const kind = (): RemoteErrorKind => {
    if (code === "23505") return "duplicate";
    if (code === "23503") return "not-yet";
    if (status === 401 || code === "PGRST301" || code === "PGRST303") return "signed-out";
    // Without a status there was no answer at all.
    if (!status || status >= 500 || status === 408 || status === 429) return "unreachable";
    return "refused";
  };
  return new RemoteError(kind(), error.message);
}

export function createSupabaseRemote(client: SupabaseClient<Database>): Remote {
  let owner: string | undefined;

  async function userId() {
    const { data, error } = await client.auth.getSession();
    // An expired session is renewed here, which needs a connection.
    if (error) throw new RemoteError(error.status ? "signed-out" : "unreachable", error.message);
    if (!data.session) throw new RemoteError("signed-out", "Not signed in.");
    owner = data.session.user.id;
    return owner;
  }

  // The first folder is the owner. This device leaves it out, because an
  // archive can be started before there is an account.
  const withOwner = (path: string) => `${owner}/${path}`;
  const withoutOwner = (path: string) => path.slice(path.indexOf("/") + 1);

  function toServer<K extends Kind>(kind: K, data: RowData<K>): RowData<K> {
    if (kind !== "attachments") return data;
    const file = data as RowData<"attachments">;
    return {
      ...file,
      file_path: withOwner(file.file_path),
      preview_path: file.preview_path && withOwner(file.preview_path),
    } as unknown as RowData<K>;
  }

  function fromServer<K extends Kind>(kind: K, row: unknown): ServerRow<K> {
    if (kind !== "attachments") return row as ServerRow<K>;
    const file = row as ServerRow<"attachments">;
    return {
      ...file,
      file_path: withoutOwner(file.file_path),
      preview_path: file.preview_path && withoutOwner(file.preview_path),
    } as unknown as ServerRow<K>;
  }

  // supabase-js cannot follow a table name that is only known at run time, so
  // the tables are untyped here and typed again by the interface.
  const untyped = client as unknown as SupabaseClient;
  const table = (kind: string) => untyped.from(kind);
  const key = (kind: Kind, id: string): Record<string, string> => {
    if (kind !== "memory_tags") return { id };
    const [memory_id = "", tag_id = ""] = id.split(":");
    return { memory_id, tag_id };
  };

  const files = client.storage.from(ATTACHMENTS_BUCKET);

  return {
    userId,

    async pull(kind, after, limit) {
      const { data, error, status } = await table(kind)
        .select("*")
        .gt("revision", after)
        .order("revision")
        .limit(limit);
      if (error) throw toRemoteError(error, status);
      return data.map((row) => fromServer(kind, row));
    },

    async get(kind, id) {
      const { data, error, status } = await table(kind)
        .select("*")
        .match(key(kind, id))
        .maybeSingle();
      if (error) throw toRemoteError(error, status);
      return data && fromServer(kind, data);
    },

    async insert(kind, rows) {
      const conflict = kind === "memory_tags" ? "memory_id,tag_id" : "id";
      const { error, status } = await table(kind).upsert(
        rows.map((row) => toServer(kind, row) as object),
        { onConflict: conflict, ignoreDuplicates: true },
      );
      if (error) throw toRemoteError(error, status);
      // Rows that already existed are not returned by an insert, so read them all.
      const parents = [...new Set(rows.map((row) => (row as RowData<"memory_tags">).memory_id))];
      const found =
        kind === "memory_tags"
          ? await table(kind).select("*").in("memory_id", parents)
          : await table(kind)
              .select("*")
              .in(
                "id",
                rows.map((row) => (row as RowData<"tags">).id),
              );
      if (found.error) throw toRemoteError(found.error, found.status);
      return found.data.map((row) => fromServer(kind, row));
    },

    async update(kind, id, data, revision) {
      const {
        data: saved,
        error,
        status,
      } = await table(kind)
        .update(toServer(kind, data) as object)
        .match({ ...key(kind, id), revision })
        .select("*");
      if (error) throw toRemoteError(error, status);
      return saved[0] ? fromServer(kind, saved[0]) : null;
    },

    async findByName(kind, name) {
      const { data, error, status } = await table(kind).select("id, name").is("deleted_at", null);
      if (error) throw toRemoteError(error, status);
      return data.find((row) => row.name.toLowerCase() === name.toLowerCase()) ?? null;
    },

    async upload(path, data, type) {
      // An ArrayBuffer, because React Native cannot send a Blob made from bytes.
      const body = data.slice().buffer;
      const { error } = await files.upload(withOwner(path), body, {
        contentType: type,
        upsert: true,
      });
      if (error) throw toRemoteError(error);
    },

    async download(path) {
      const { data, error } = await files.createSignedUrl(withOwner(path), 600);
      if (error) {
        const problem = toRemoteError(error);
        if (problem.kind === "refused") return null;
        throw problem;
      }
      const response = await fetch(data.signedUrl).catch((reason: Error) => {
        throw new RemoteError("unreachable", reason.message);
      });
      if (response.status === 400 || response.status === 404) return null;
      if (!response.ok) throw toRemoteError({ message: response.statusText }, response.status);
      return new Uint8Array(await response.arrayBuffer());
    },

    async removeFiles(paths) {
      const { error } = await files.remove(paths.map(withOwner));
      if (error) throw toRemoteError(error);
    },

    async getProfile() {
      const { data, error, status } = await client
        .from("profiles")
        .select("full_name, birthday")
        .single();
      if (error) throw toRemoteError(error, status);
      return data;
    },

    async saveProfile(profile) {
      const { error, status } = await client
        .from("profiles")
        .update(profile)
        .eq("id", owner ?? (await userId()));
      if (error) throw toRemoteError(error, status);
    },

    async reportSync({ id, name, lastRevision }) {
      const { error, status } = await client.from("sync_metadata").upsert(
        {
          device_id: id,
          device_name: name,
          last_pulled_revision: lastRevision,
          last_synced_at: new Date().toISOString(),
          sync_status: "idle",
        },
        { onConflict: "user_id,device_id" },
      );
      if (error) throw toRemoteError(error, status);
    },
  };
}
