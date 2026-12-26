import type { Collection, LocalDate, Memory } from "@lifeline/shared";
import { type Archive, getLocalProfile } from "@lifeline/sync-engine";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

export interface Profile {
  fullName: string;
  birthday: LocalDate | null;
}

interface Content {
  memories: Memory[];
  collections: Collection[];
  profile: Profile;
}

interface Value extends Content {
  archive: Archive;
  /** Files that came from the server since the app was opened. */
  arrived: ReadonlySet<string>;
}

const ArchiveContext = createContext<Value | null>(null);

/** Many changes can arrive at once during a sync. The screen follows a few times a second. */
const FOLLOW_MS = 250;

async function read(archive: Archive): Promise<Content> {
  const [memories, collections, profile] = await Promise.all([
    archive.memories.list(),
    archive.memories.listCollections(),
    getLocalProfile(archive.store),
  ]);
  return { memories, collections, profile };
}

/** Keeps what the screens show the same as the local database. */
export function ArchiveProvider({
  archive,
  onError,
  children,
}: {
  archive: Archive;
  onError: (error: unknown) => void;
  children: ReactNode;
}) {
  const [content, setContent] = useState<Content>();
  const [arrived, setArrived] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    let isStopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let waiting: string[] = [];
    const update = async () => {
      timer = undefined;
      try {
        const next = await read(archive);
        if (!isStopped) setContent(next);
      } catch (error) {
        if (!isStopped) onError(error);
      }
    };
    const plan = (delay: number) => {
      timer ??= setTimeout(update, delay);
    };
    let last = 0;
    const stopChanges = archive.onChange(() => {
      // The first of several changes is shown at once.
      const now = Date.now();
      plan(now - last > FOLLOW_MS ? 0 : FOLLOW_MS);
      last = now;
    });
    let fileTimer: ReturnType<typeof setTimeout> | undefined;
    const stopFiles = archive.onFile((path) => {
      waiting.push(path);
      fileTimer ??= setTimeout(() => {
        fileTimer = undefined;
        const paths = waiting;
        waiting = [];
        setArrived((current) => new Set([...current, ...paths]));
      }, FOLLOW_MS);
    });
    void update();
    return () => {
      isStopped = true;
      clearTimeout(timer);
      clearTimeout(fileTimer);
      stopChanges();
      stopFiles();
    };
  }, [archive, onError]);

  const value = useMemo(
    () => content && { archive, arrived, ...content },
    [archive, arrived, content],
  );
  return value ? <ArchiveContext value={value}>{children}</ArchiveContext> : null;
}

export function useArchive(): Value {
  const value = useContext(ArchiveContext);
  if (!value) throw new Error("Missing ArchiveProvider.");
  return value;
}

export function useArchiveStatus() {
  const { archive } = useArchive();
  return useSyncExternalStore(archive.subscribe, archive.getStatus);
}
