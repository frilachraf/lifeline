import type { Database } from "@lifeline/database";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SyncEngine, type SyncStatus } from "./engine";
import { createLocalRepository, type LocalRepository } from "./local-repository";
import type { Connectivity, FileStore, SqlDatabase } from "./ports";
import { createSupabaseRemote, type Remote, RemoteError } from "./remote";
import { type Server, serverSchema } from "./server";
import { LocalStore } from "./store";

export interface ArchiveOptions {
  db: SqlDatabase;
  files: FileStore;
  connectivity: Connectivity;
  deviceName: string;
  keepOriginals: boolean;
  /** The server this app was built for. Without it, the sign-in form asks for one. */
  builtInServer?: Server | null;
}

export interface ArchiveStatus extends SyncStatus {
  server: Server | null;
  /** Who is signed in on this device, or null. */
  email: string | null;
}

const NO_SYNC: SyncStatus = {
  state: "signed-out",
  pending: 0,
  problems: 0,
  lastSyncedAt: null,
};

const signedOut = () => Promise.reject(new RemoteError("signed-out", "Not signed in."));
/** In place of a server, before one is chosen. Asking who is signed in is always the first step. */
const NO_REMOTE = { userId: signedOut } as unknown as Remote;

const SESSION = "session";
const SERVER = "server";

/**
 * The archive on one device: the local database, the account, and the sync
 * between them. It works without an account, which can be added at any time.
 */
export class Archive {
  private engine: SyncEngine;
  private client: SupabaseClient<Database> | null = null;
  private stopEngine = () => {};
  private listeners = new Set<() => void>();
  private status: ArchiveStatus = { ...NO_SYNC, server: null, email: null };
  readonly memories: LocalRepository;

  private constructor(
    readonly store: LocalStore,
    private readonly options: ArchiveOptions,
  ) {
    this.engine = this.createEngine(NO_REMOTE);
    this.memories = createLocalRepository(store, options.files, (path) => this.fetchFile(path));
  }

  static async open(options: ArchiveOptions): Promise<Archive> {
    const store = await LocalStore.open(options.db);
    const archive = new Archive(store, options);
    const saved = JSON.parse((await store.meta(SERVER)) ?? "null") as Server | null;
    await archive.connect(saved ?? options.builtInServer ?? null);
    return archive;
  }

  get builtInServer(): Server | null {
    return this.options.builtInServer ?? null;
  }

  getStatus = (): ArchiveStatus => this.status;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Called after every change to what a screen shows. */
  onChange(listener: () => void): () => void {
    return this.store.subscribe(({ hasContent }) => {
      if (hasContent) listener();
    });
  }

  /** Called with the path of every file that arrives. */
  onFile(listener: (path: string) => void): () => void {
    return this.store.subscribeToFiles(listener);
  }

  fetchFile(path: string): Promise<boolean> {
    return this.engine.fetchFile(path);
  }

  sync(): Promise<SyncStatus> {
    return this.engine.sync();
  }

  /** What the button does: also tries what was put aside. */
  async syncNow(): Promise<void> {
    await this.store.retryProblems();
    await this.engine.sync();
  }

  async signIn(input: Server, email: string, password: string): Promise<void> {
    const server = serverSchema.parse(input);
    const current = this.status.server;
    if (!this.client || current?.url !== server.url || current.key !== server.key) {
      await this.connect(server);
    }
    if (!this.client) throw new Error("No server.");
    const { data, error } = await this.client.auth.signInWithPassword({ email, password });
    if (error) throw new Error(signInProblem(error, Boolean(this.builtInServer)));
    await this.store.write((changes) => changes.meta(SERVER, JSON.stringify(server)));
    this.update({ email: data.user.email ?? null });
    void this.engine.sync();
  }

  /** The archive stays on this device, and new changes wait for the next sign-in. */
  async signOut(): Promise<void> {
    // Only this device. Without a connection, forgetting the session here is what counts.
    await this.client?.auth.signOut({ scope: "local" }).catch(() => {});
    await this.store.write((changes) => changes.run("delete from meta where key = ?1", [SESSION]));
    await this.connect(this.status.server);
  }

  /** Removes everything from this device, including what was never sent. */
  async erase(): Promise<void> {
    const files = await this.store.allFiles();
    await this.store.clear();
    await Promise.all(files.map(({ path }) => this.options.files.remove(path)));
    void this.engine.sync();
  }

  close() {
    this.stopEngine();
    void this.client?.auth.stopAutoRefresh();
  }

  // -------------------------------------------------------------------------

  private createEngine(remote: Remote) {
    const { files, deviceName, keepOriginals } = this.options;
    return new SyncEngine({ store: this.store, files, remote, deviceName, keepOriginals });
  }

  private async connect(server: Server | null) {
    this.close();
    this.client = server ? this.createClient(server) : null;
    // Read from storage, not from the server, so that it works without a connection.
    const session = JSON.parse((await this.store.meta(SESSION)) ?? "null");
    this.engine = this.createEngine(this.client ? createSupabaseRemote(this.client) : NO_REMOTE);
    const stopStatus = this.engine.subscribe(() => this.update(this.engine.getStatus()));
    const stopSync = this.engine.start(this.options.connectivity);
    this.stopEngine = () => {
      stopStatus();
      stopSync();
    };
    this.update({ ...NO_SYNC, server, email: session?.user?.email ?? null });
  }

  private createClient({ url, key }: Server) {
    const { store } = this;
    return createClient<Database>(url, key, {
      auth: {
        storageKey: SESSION,
        detectSessionInUrl: false,
        storage: {
          getItem: (name) => store.meta(name),
          setItem: (name, value) => store.write((changes) => changes.meta(name, value)),
          removeItem: (name) =>
            store.write((changes) => changes.run("delete from meta where key = ?1", [name])),
        },
      },
    });
  }

  private update(changes: Partial<ArchiveStatus>) {
    this.status = { ...this.status, ...changes };
    for (const listener of this.listeners) listener();
  }
}

function signInProblem(
  error: { code?: string; status?: number },
  hasBuiltInServer: boolean,
): string {
  switch (error.code) {
    case "invalid_credentials":
      return "That email and password don’t match.";
    case "email_not_confirmed":
      return "Confirm your email first, with the link we sent you.";
    case "over_request_rate_limit":
      return "Too many attempts. Wait a few minutes, then try again.";
  }
  // Someone who never chose a server cannot check its address or key.
  if (!error.status && hasBuiltInServer) {
    return "We couldn’t reach Lifeline. Check your connection, then try again.";
  }
  if (!error.status) return "We couldn’t reach the server. Check the address and your connection.";
  if (error.status === 401 && !hasBuiltInServer) return "The server doesn’t accept this key.";
  return "We couldn’t sign you in. Please try again.";
}
