"use client";

import type { MemoryChanges } from "@lifeline/database";
import type { Memory } from "@lifeline/shared";
import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { usePlatform } from "./platform";

export const memoriesKey = ["memories"];
export const collectionsKey = ["collections"];

export function useMemories() {
  const { repository } = usePlatform();
  return useQuery({ queryKey: memoriesKey, queryFn: () => repository.list() });
}

export function useCollections() {
  const { repository } = usePlatform();
  return useQuery({ queryKey: collectionsKey, queryFn: () => repository.listCollections() });
}

/** Reads everything again after a change made with the repository. */
export function useRefresh() {
  const client = useQueryClient();
  const { refresh } = usePlatform();
  return useCallback(async () => {
    refresh();
    await client.invalidateQueries();
  }, [client, refresh]);
}

function patchCached(client: QueryClient, id: string, changes: MemoryChanges) {
  client.setQueryData<Memory[]>(memoriesKey, (memories) =>
    memories?.map((memory) => (memory.id === id ? { ...memory, ...changes } : memory)),
  );
}

/**
 * Changes a memory on screen at once and saves it behind. If saving fails, only
 * the changed fields go back, so another change made meanwhile is kept.
 */
export function usePatchMemory() {
  const client = useQueryClient();
  const { repository } = usePlatform();
  return useMutation({
    mutationKey: ["patch-memory"],
    // One at a time, so that quick drags are saved in the order they were made.
    scope: { id: "patch-memory" },
    mutationFn: ({ id, changes }: { id: string; changes: MemoryChanges }) =>
      repository.patch(id, changes),
    onMutate: async ({ id, changes }) => {
      await client.cancelQueries({ queryKey: memoriesKey });
      const before = client.getQueryData<Memory[]>(memoriesKey)?.find((memory) => memory.id === id);
      patchCached(client, id, changes);
      return before;
    },
    onError: (_error, { id, changes }, before) => {
      if (!before) return;
      const undone = Object.fromEntries(
        Object.keys(changes).map((key) => [key, before[key as keyof MemoryChanges]]),
      );
      patchCached(client, id, undone);
    },
    // The last of several quick changes reads the result of all of them.
    onSettled: () => {
      if (client.isMutating({ mutationKey: ["patch-memory"] }) === 1) {
        return client.invalidateQueries({ queryKey: memoriesKey });
      }
    },
  });
}
