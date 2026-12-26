import { type BackupProgress, backupName, restoreBackup, writeBackup } from "@lifeline/database";
import { today } from "@lifeline/shared";
import { type Archive, localPath, localPreviewPath } from "@lifeline/sync-engine";
import { getDocumentAsync } from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import { shareAsync } from "expo-sharing";
import type { Profile } from "./archive-context";
import { files, storedFile } from "./device";

type OnProgress = (progress: BackupProgress) => void;

/** Writes the backup and lets the person choose where it goes. */
export async function saveBackup(archive: Archive, profile: Profile, onProgress: OnProgress) {
  const folder = new Directory(Paths.cache, "backup");
  // Only the last one stays, until Android needs the space.
  if (folder.exists) folder.delete();
  folder.create({ intermediates: true });
  const file = new File(folder, backupName(today()));
  file.create();
  const handle = file.open();
  let counts: Awaited<ReturnType<typeof writeBackup>>;
  try {
    counts = await writeBackup({
      repository: archive.memories,
      profile,
      readFile: async (path) => {
        // Only small copies are kept on the phone. The backup has the originals.
        if (!(await archive.fetchFile(path))) {
          throw new Error(
            "Some originals are not on this phone. Connect to the internet and try again.",
          );
        }
        return storedFile(path).bytes();
      },
      sink: (chunk) => handle.writeBytes(chunk),
      onProgress,
    });
  } finally {
    handle.close();
  }
  await shareAsync(file.uri, { mimeType: "application/zip", dialogTitle: "Keep your backup" });
  return counts;
}

/** Undefined when no file was chosen. */
export async function chooseAndRestore(archive: Archive, onProgress: OnProgress) {
  const picked = await getDocumentAsync({
    type: ["application/zip", "application/octet-stream", "application/x-zip-compressed"],
    copyToCacheDirectory: true,
  });
  const [asset] = picked.assets ?? [];
  if (!asset) return undefined;
  const file = new File(asset.uri);
  const handle = file.open();
  try {
    return await restoreBackup({
      source: {
        size: file.size,
        async read(start, end) {
          handle.offset = start;
          return handle.readBytes(end - start);
        },
      },
      repository: archive.memories,
      async addFile(memoryId, { id, name, type, data, preview }) {
        await files.write(localPath(memoryId, id, name), data);
        if (preview) await files.write(localPreviewPath(memoryId, id), preview);
        await archive.memories.recordFile(memoryId, {
          id,
          name,
          type,
          size: data.byteLength,
          hasPreview: preview !== null,
        });
      },
      onProgress,
    });
  } finally {
    handle.close();
    file.delete();
  }
}
