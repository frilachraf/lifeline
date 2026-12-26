"use client";

import { type BackupProgress, backupName, restoreBackup, writeBackup } from "@lifeline/database";
import { type LocalDate, today } from "@lifeline/shared";
import { Button } from "@lifeline/ui";
import { useRef, useState } from "react";
import { FormError } from "./form-error";
import { usePlatform } from "./platform";
import { useRefresh } from "./queries";

/** Everything in one file, to keep somewhere safe or to move to another archive. */
export function BackupSection({
  profile,
}: {
  profile: { fullName: string; birthday: LocalDate | null };
}) {
  const { repository, readFile, createFile } = usePlatform();
  const refresh = useRefresh();
  const input = useRef<HTMLInputElement>(null);
  const [working, setWorking] = useState<string>();
  const [result, setResult] = useState<string>();
  const [error, setError] = useState<string>();

  async function run(label: string, action: () => Promise<string | undefined>) {
    setWorking(label);
    setResult(undefined);
    setError(undefined);
    try {
      setResult(await action());
    } catch (problem) {
      console.error(problem);
      setError(problem instanceof Error ? problem.message : String(problem));
    } finally {
      setWorking(undefined);
    }
  }

  const progress =
    (label: string) =>
    ({ done, total }: BackupProgress) =>
      setWorking(`${label} ${done + 1} of ${total}…`);

  function save() {
    return run("Preparing…", async () => {
      const file = await createFile(backupName(today()));
      if (!file) return undefined;
      try {
        const { memories, files } = await writeBackup({
          repository,
          profile,
          readFile,
          sink: file.write,
          onProgress: progress("Saving file"),
        });
        await file.close();
        return `Saved ${count(memories, "memory", "memories")} and ${count(files, "file", "files")}.`;
      } catch (problem) {
        await file.abort();
        throw problem;
      }
    });
  }

  function restore(file: File) {
    return run("Reading the backup…", async () => {
      const { added, skipped } = await restoreBackup({
        source: {
          size: file.size,
          read: async (start, end) => new Uint8Array(await file.slice(start, end).arrayBuffer()),
        },
        repository,
        addFile: (memoryId, { id, name, type, data, preview }) =>
          repository.addFile(memoryId, {
            id,
            name,
            data: new Blob([new Uint8Array(data)], { type }),
            preview: preview && new Blob([new Uint8Array(preview)], { type: "image/webp" }),
          }),
        onProgress: progress("Restoring memory"),
      }).finally(refresh);
      const kept = skipped > 0 ? ` ${count(skipped, "was", "were")} already here.` : "";
      return `Restored ${count(added, "memory", "memories")}.${kept}`;
    });
  }

  return (
    <section aria-labelledby="backup">
      <h2 id="backup" className="font-display text-2xl">
        Backup
      </h2>
      <p className="mt-1 max-w-[60ch] text-sm leading-relaxed text-ink-soft">
        One ZIP file with all your words, photographs and videos. It isn’t encrypted, so keep it
        somewhere private. Restoring only adds what is missing.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" disabled={Boolean(working)} onClick={save}>
          Save a backup
        </Button>
        <Button
          variant="outline"
          disabled={Boolean(working)}
          onClick={() => input.current?.click()}
        >
          Restore a backup
        </Button>
        <input
          ref={input}
          type="file"
          accept=".zip,application/zip"
          aria-label="Backup file"
          className="hidden"
          onChange={({ target }) => {
            const [file] = target.files ?? [];
            target.value = "";
            if (file) void restore(file);
          }}
        />
      </div>
      <p role="status" className="mt-3 text-sm empty:hidden">
        {working ?? result}
      </p>
      <FormError>{error}</FormError>
    </section>
  );
}

const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;
