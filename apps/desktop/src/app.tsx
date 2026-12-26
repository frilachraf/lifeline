import {
  AppShell,
  CalendarScreen,
  CollectionsScreen,
  EditMemoryScreen,
  EmptyPage,
  MemoriesScreen,
  MemoryScreen,
  NewMemoryScreen,
  Page,
  PhotosScreen,
  type Platform,
  PlatformProvider,
  ProfileForm,
  readCalendarParams,
  readDate,
  readMemoriesParams,
  TimelineScreen,
  useCollections,
  useMemories,
} from "@lifeline/features";
import type { LocalDate } from "@lifeline/shared";
import {
  type Archive,
  describeSync,
  getLocalProfile,
  saveLocalProfile,
} from "@lifeline/sync-engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createBackupFile, files, openFile } from "./host";
import { Link, navigate, useLocation } from "./router";
import { SettingsScreen } from "./settings";

/** Many changes can arrive at once during a sync. The screen follows a few times a second. */
const FOLLOW_MS = 300;

export function App({ archive, fileUrl }: { archive: Archive; fileUrl: (path: string) => string }) {
  const { path } = useLocation();
  const arrived = useArrivedFiles(archive);
  const platform = useMemo<Platform>(
    () => ({
      repository: archive.memories,
      path,
      Link,
      navigate,
      // The number makes the window look again for a picture that was not there before.
      mediaUrl: (file) => fileUrl(file) + (arrived.has(file) ? "?arrived" : ""),
      openFile: (file) => {
        void archive.fetchFile(file).then(() => openFile(file).catch(console.error));
      },
      readFile: async (file) => {
        if (!(await archive.fetchFile(file))) {
          throw new Error(
            "Some photographs are not on this computer yet. Connect to the internet and try again.",
          );
        }
        return files.read(file);
      },
      createFile: createBackupFile,
      refresh: () => {},
    }),
    [archive, path, fileUrl, arrived],
  );
  return (
    <PlatformProvider value={platform}>
      <FollowChanges archive={archive} />
      <AppShell status={<SyncNote archive={archive} />}>
        <Screen archive={archive} />
      </AppShell>
    </PlatformProvider>
  );
}

function useArrivedFiles(archive: Archive): ReadonlySet<string> {
  const [arrived, setArrived] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let waiting: string[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = archive.onFile((path) => {
      waiting.push(path);
      timer ??= setTimeout(() => {
        timer = undefined;
        const paths = waiting;
        waiting = [];
        setArrived((current) => new Set([...current, ...paths]));
      }, FOLLOW_MS);
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [archive]);
  return arrived;
}

/** Reads the screen's data again when a sync has changed it. */
function FollowChanges({ archive }: { archive: Archive }) {
  const client = useQueryClient();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = archive.onChange(() => {
      timer ??= setTimeout(() => {
        timer = undefined;
        void client.invalidateQueries();
      }, FOLLOW_MS);
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [archive, client]);
  return null;
}

export function useArchiveStatus(archive: Archive) {
  return useSyncExternalStore(archive.subscribe, archive.getStatus);
}

function SyncNote({ archive }: { archive: Archive }) {
  const status = useArchiveStatus(archive);
  return (
    <Link
      href="/settings"
      className="mb-2 flex min-h-11 items-center text-[13px] text-ink-soft hover:text-ink hover:underline"
    >
      {describeSync(status, "computer")}
    </Link>
  );
}

function Screen({ archive }: { archive: Archive }) {
  const { path, params } = useLocation();
  const { data: memories, error, isFetching } = useMemories();
  const { data: collections } = useCollections();
  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: () => getLocalProfile(archive.store),
  });
  if (error) {
    return (
      <Page title="Lifeline" subtitle="Something went wrong.">
        <EmptyPage title="We couldn’t open your archive">{String(error)}</EmptyPage>
      </Page>
    );
  }
  // Reading takes a moment, too short for a message.
  if (!memories || !collections || !profile) return null;

  const all = { memories, collections };
  const [, section, id, action] = path.split("/");
  switch (section) {
    case "":
      return profile.birthday ? (
        <TimelineScreen birthday={profile.birthday} />
      ) : (
        <Welcome archive={archive} fullName={profile.fullName} />
      );
    case "calendar":
      return (
        <CalendarScreen
          {...readCalendarParams(params)}
          memories={memories}
          birthday={profile.birthday}
        />
      );
    case "photos":
      return <PhotosScreen memories={memories} />;
    case "collections":
      return <CollectionsScreen {...all} />;
    case "settings":
      return <SettingsScreen archive={archive} profile={profile} />;
    case "memories": {
      if (!id) return <MemoriesScreen {...all} params={readMemoriesParams(params)} />;
      if (id === "new") return <NewMemoryScreen {...all} date={readDate(params.date)} />;
      const memory = memories.find((item) => item.id === id);
      // A memory that was saved just now is in the next answer.
      if (!memory && isFetching) return null;
      if (!memory) break;
      return action === "edit" ? (
        <EditMemoryScreen key={id} {...all} memory={memory} />
      ) : (
        <MemoryScreen key={id} memory={memory} collections={collections} />
      );
    }
  }
  return (
    <Page title="This page is empty" subtitle="It may have been deleted.">
      <Link href="/" className="font-bold underline underline-offset-4">
        Back to my timeline
      </Link>
    </Page>
  );
}

function Welcome({ archive, fullName }: { archive: Archive; fullName: string }): ReactNode {
  return (
    <Page
      title={fullName ? `Hello, ${fullName}` : "Hello"}
      subtitle="A little archive of life, one moment at a time."
    >
      <ProfileForm
        fullName={fullName}
        birthday={null}
        submitLabel="Start my timeline"
        onSave={(profile: { fullName: string; birthday: LocalDate }) =>
          saveLocalProfile(archive.store, profile)
        }
      />
      <p className="mt-10 max-w-[396px] border-t border-rule pt-5 text-[15px] leading-relaxed">
        Do you already use Lifeline somewhere else?{" "}
        <Link href="/settings" className="font-bold underline underline-offset-4">
          Sign in to bring your archive here
        </Link>
      </p>
    </Page>
  );
}
