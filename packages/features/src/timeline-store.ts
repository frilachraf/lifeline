"use client";

import { clampZoom, DEFAULT_ZOOM, type LocalDate, type MemoryFilter } from "@lifeline/shared";
import { create } from "zustand";
import type { MemoryDefaults } from "./memory-form";

/** What the inspector shows. */
export type Selection =
  | { kind: "memory"; id: string }
  /** Cards that had no room of their own at this zoom. */
  | { kind: "stack"; ids: string[] }
  | { kind: "new"; key: string; defaults: MemoryDefaults }
  | null;

interface TimelineState {
  pxPerDay: number;
  filter: MemoryFilter;
  selection: Selection;
  /** Asks the board to scroll here. A new object each time, so the same date works twice. */
  target: { date: LocalDate } | null;
  setZoom: (pxPerDay: number) => void;
  setFilter: (changes: MemoryFilter) => void;
  clearFilter: () => void;
  select: (selection: Selection) => void;
  startNew: (defaults: MemoryDefaults) => void;
  goTo: (date: LocalDate) => void;
}

export const useTimeline = create<TimelineState>()((set) => ({
  pxPerDay: DEFAULT_ZOOM,
  filter: {},
  selection: null,
  target: null,
  setZoom: (pxPerDay) => set({ pxPerDay: clampZoom(pxPerDay) }),
  setFilter: (changes) => set(({ filter }) => ({ filter: { ...filter, ...changes } })),
  clearFilter: () => set({ filter: {} }),
  select: (selection) => set({ selection }),
  startNew: (defaults) => set({ selection: { kind: "new", key: crypto.randomUUID(), defaults } }),
  goTo: (date) => set({ target: { date } }),
}));
