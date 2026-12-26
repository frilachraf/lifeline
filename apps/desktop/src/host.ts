import type { FileStore, SqlDatabase } from "@lifeline/sync-engine";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";

// The Rust side, in src-tauri/src/lib.rs. Nothing else in the app talks to it.

export const database: SqlDatabase = {
  select: (sql, params = []) => invoke("db_select", { sql, params }),
  batch: (statements) =>
    invoke("db_batch", {
      statements: statements.map(({ sql, params = [] }) => ({ sql, params })),
    }),
};

export const files: FileStore = {
  async read(path) {
    return new Uint8Array(await invoke<ArrayBuffer>("file_read", { path }));
  },
  // As raw bytes, because a 50 MB video written out as JSON would take seconds.
  write: (path, data) => invoke("file_write", data, { headers: { path } }),
  copy: (from, to) => invoke("file_copy", { from, to }),
  remove: (path) => invoke("file_remove", { path }),
};

/** Opens a photograph in the program the person uses for photographs. */
export const openFile = (path: string) => invoke<void>("file_open", { path });

/** An address the window can load, straight from disk. */
export async function createFileUrls(): Promise<(path: string) => string> {
  const folder = await invoke<string>("files_folder");
  return (path) => convertFileSrc(`${folder}\\${path.replaceAll("/", "\\")}`);
}

export async function createBackupFile(name: string) {
  if (!(await invoke<boolean>("backup_create", { name }))) return null;
  return {
    write: (chunk: Uint8Array) => invoke<void>("backup_write", chunk),
    close: () => invoke<void>("backup_close", { keep: true }),
    abort: () => invoke<void>("backup_close", { keep: false }),
  };
}
