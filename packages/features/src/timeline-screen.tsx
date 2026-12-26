"use client";

import {
  filterMemories,
  isFiltering,
  type LocalDate,
  type Memory,
  memoryDates,
  memoryTitle,
  today as readToday,
} from "@lifeline/shared";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { saveProblem } from "./errors";
import { Inspector } from "./inspector";
import { Notice } from "./memory-actions";
import { EmptyPage, Page } from "./page";
import { usePlatform } from "./platform";
import { useCollections, useMemories, usePatchMemory, useRefresh } from "./queries";
import { TimelineBoard } from "./timeline-board";
import { useTimeline } from "./timeline-store";
import { useIsWide } from "./use-media";
import { VerticalTimeline } from "./vertical-timeline";

const NOTICE_MS = 12_000;

interface NoticeState {
  text: string;
  undo?: () => Promise<void> | void;
}

/** Changes at midnight, also on a computer that is never turned off. */
function useToday(): LocalDate | undefined {
  return useSyncExternalStore<LocalDate | undefined>(
    (onChange) => {
      const timer = setInterval(onChange, 60_000);
      return () => clearInterval(timer);
    },
    () => readToday(),
    () => undefined,
  );
}

export function TimelineScreen({ birthday }: { birthday: LocalDate | null }) {
  const { data: all, isError } = useMemories();
  const { data: collections = [] } = useCollections();
  const { repository } = usePlatform();
  const { filter, setFilter, clearFilter, startNew, goTo, select } = useTimeline();
  const refresh = useRefresh();
  const patch = usePatchMemory();
  const isWide = useIsWide();
  const today = useToday();
  const [notice, setNotice] = useState<NoticeState>();

  const memories = useMemo(() => filterMemories(all ?? [], filter), [all, filter]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(undefined), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  // The board's choices should not still be there after visiting another page.
  useEffect(
    () => () => {
      select(null);
      clearFilter();
    },
    [select, clearFilter],
  );

  function move(memory: Memory, dates: Pick<Memory, "startDate" | "endDate">) {
    const { startDate, endDate } = memory;
    const onError = (error: Error) => setNotice({ text: saveProblem(error) });
    setNotice({
      text: `“${memoryTitle(memory)}” is now ${memoryDates({ ...memory, ...dates })}.`,
      undo: () => {
        setNotice(undefined);
        patch.mutate({ id: memory.id, changes: { startDate, endDate } }, { onError });
      },
    });
    patch.mutate({ id: memory.id, changes: dates }, { onError });
  }

  const years = all?.map(({ startDate }) => startDate.slice(0, 4)) ?? [];
  const span = [...new Set([years.at(-1), years[0]])].filter(Boolean).join("–");
  const isEmpty = all?.length === 0;

  return (
    <Page
      title="My timeline"
      subtitle="A little archive of life, one moment at a time."
      isFlush={isWide}
      onAdd={isWide ? () => startNew({}) : undefined}
      footer={
        all && (
          <span>
            {all.length} {all.length === 1 ? "memory" : "memories"}
            {span && ` · ${span}`}
          </span>
        )
      }
    >
      {isError && !all && (
        <EmptyPage title="We couldn’t open your archive">
          Check your connection, then reload the page.
        </EmptyPage>
      )}
      {all && isWide && today && (
        <>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="relative flex min-h-0 flex-1">
              <TimelineBoard
                memories={memories}
                allMemories={all}
                birthday={birthday}
                today={today}
                onPatch={move}
              >
                <input
                  type="search"
                  aria-label="Search the timeline"
                  placeholder="Search your memories"
                  value={filter.text ?? ""}
                  onChange={({ target }) => setFilter({ text: target.value })}
                  className="h-11 w-60 rounded-control border border-rule bg-sheet px-3 text-[15px] placeholder:text-ink-soft"
                />
                <label className="flex min-h-11 cursor-pointer items-center gap-2 px-2 text-sm">
                  <input
                    type="checkbox"
                    checked={filter.favoritesOnly ?? false}
                    onChange={({ target }) => setFilter({ favoritesOnly: target.checked })}
                    className="size-4 accent-ink"
                  />
                  Favourites
                </label>
                {isFiltering(filter) && (
                  <p role="status" className="text-sm">
                    {memories.length} of {all.length} memories.{" "}
                    {memories[0] && filter.text && (
                      <button
                        type="button"
                        onClick={() => memories[0] && goTo(memories[0].startDate)}
                        className="min-h-11 cursor-pointer px-1 font-bold underline underline-offset-4"
                      >
                        Go to the latest
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={clearFilter}
                      className="min-h-11 cursor-pointer px-1 font-bold underline underline-offset-4"
                    >
                      Show all
                    </button>
                  </p>
                )}
              </TimelineBoard>
              {isEmpty && (
                <div className="pointer-events-none absolute inset-x-0 top-20">
                  <EmptyPage title="The first page is still blank">
                    Drag a photograph onto a date, or press + to add your first memory.
                  </EmptyPage>
                </div>
              )}
              {notice && (
                <Notice
                  className="absolute top-20 left-1/2 z-40 w-max max-w-[90%] -translate-x-1/2 shadow-paper"
                  action={notice.undo && "Undo"}
                  onAction={notice.undo}
                  onClose={() => setNotice(undefined)}
                >
                  {notice.text}
                </Notice>
              )}
            </div>
          </div>
          <Inspector
            memories={all}
            collections={collections}
            onDeleted={(memory) =>
              setNotice({
                text: "Memory deleted.",
                undo: async () => {
                  await repository.restore(memory.id);
                  await refresh();
                  setNotice(undefined);
                  select({ kind: "memory", id: memory.id });
                },
              })
            }
          />
        </>
      )}
      {all && !isWide && (
        // Before the size of the screen is known, only a phone may show this.
        <div className="lg:hidden">
          {isEmpty ? (
            <EmptyPage title="The first page is still blank">
              Press + to add your first memory, however small.
            </EmptyPage>
          ) : (
            <VerticalTimeline memories={all} />
          )}
        </div>
      )}
    </Page>
  );
}
