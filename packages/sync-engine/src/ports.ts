// What each platform provides. Everything else in this package is shared.

export type SqlValue = string | number | null;

export interface Statement {
  sql: string;
  params?: SqlValue[];
}

/** Any SQLite: expo-sqlite, rusqlite in the desktop app, or node:sqlite in tests. */
export interface SqlDatabase {
  select<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  /** Runs all statements in one transaction: either every one is kept, or none. */
  batch(statements: Statement[]): Promise<void>;
}

/** Private files of the app. Paths look like `{memoryId}/{attachmentId}.jpg`. */
export interface FileStore {
  read(path: string): Promise<Uint8Array>;
  write(path: string, data: Uint8Array): Promise<void>;
  copy(from: string, to: string): Promise<void>;
  /** Removing a file that is not there is not an error. */
  remove(path: string): Promise<void>;
}

export interface Connectivity {
  isOnline(): boolean;
  /** Returns a function that stops listening. */
  subscribe(onChange: () => void): () => void;
}
