import { Archive } from "@lifeline/sync-engine";
import { connectivity, files, openDatabase } from "./device";

let archive: Promise<Archive> | undefined;

/** The one archive of this process, shared by the screens and the background task. */
export function getArchive(): Promise<Archive> {
  archive ??= open().catch((error) => {
    archive = undefined;
    throw error;
  });
  return archive;
}

async function open(): Promise<Archive> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return Archive.open({
    db: await openDatabase(),
    files,
    connectivity,
    deviceName: "Android phone",
    // Full-size files are fetched when they are opened, to save space and mobile data.
    keepOriginals: false,
    defaultServer: url && key ? { url, key } : null,
  });
}
