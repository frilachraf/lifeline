import type { Connectivity, FileStore, SqlDatabase } from "@lifeline/sync-engine";
import { Directory, File, Paths } from "expo-file-system";
import * as Network from "expo-network";
import * as SQLite from "expo-sqlite";
import { AppState } from "react-native";

export async function openDatabase(): Promise<SqlDatabase> {
  const db = await SQLite.openDatabaseAsync("lifeline.db");
  await db.execAsync("pragma journal_mode = wal; pragma synchronous = full;");
  return {
    select: (sql, params = []) => db.getAllAsync(sql, params),
    // The store never writes twice at once, so nothing else joins the transaction.
    batch: (statements) =>
      db.withTransactionAsync(async () => {
        for (const { sql, params = [] } of statements) await db.runAsync(sql, params);
      }),
  };
}

const ROOT = new Directory(Paths.document, "files");

/** Paths are `{memoryId}/{attachmentId}.jpg`, in the app's own private folder. */
export function storedFile(path: string): File {
  if (!/^[\w-]+\/[\w.-]+$/.test(path) || path.includes("..")) {
    throw new Error(`Not a file of the archive: ${path}`);
  }
  return new File(ROOT, ...path.split("/"));
}

/** Written next to its place first, so that a crash never leaves half a photograph. */
async function place(path: string, write: (part: File) => Promise<void>) {
  const target = storedFile(path);
  target.parentDirectory.create({ intermediates: true, idempotent: true });
  const part = new File(target.parentDirectory, `${target.name}.part`);
  await write(part);
  await part.move(target, { overwrite: true });
}

/** Takes over a file that another app or the camera made. */
export const importFile = (uri: string, path: string) =>
  place(path, (part) => new File(uri).copy(part, { overwrite: true }));

export const files: FileStore = {
  read: (path) => storedFile(path).bytes(),
  write: (path, data) =>
    place(path, async (part) => {
      part.create({ overwrite: true });
      await part.write(data);
    }),
  copy: (from, to) => place(to, (part) => storedFile(from).copy(part, { overwrite: true })),
  async remove(path) {
    const file = storedFile(path);
    if (file.exists) file.delete();
    const folder = file.parentDirectory;
    if (folder.exists && folder.list().length === 0) folder.delete();
  },
};

let isOnline = true;

export const connectivity: Connectivity = {
  isOnline: () => isOnline,
  subscribe(onChange) {
    const update = (state: Network.NetworkState) => {
      // Null means that Android does not know yet, in which case trying is best.
      const next = state.isConnected !== false;
      if (next === isOnline) return;
      isOnline = next;
      onChange();
    };
    void Network.getNetworkStateAsync().then(update);
    const network = Network.addNetworkStateListener(update);
    // Timers stop while the app is in the background, so look again on return.
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") onChange();
    });
    return () => {
      network.remove();
      app.remove();
    };
  },
};
