"use client";

import { type Collection, type Memory, memoryDates, memoryTitle, tagsIn } from "@lifeline/shared";
import { Icon } from "@lifeline/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { MemoryActions } from "./memory-actions";
import { MemoryDetails } from "./memory-details";
import { MemoryForm } from "./memory-form";
import { useRefresh } from "./queries";
import { useTimeline } from "./timeline-store";

/** The panel beside the board: one memory, its form, or a pile of memories to choose from. */
export function Inspector({
  memories,
  collections,
  onDeleted,
}: {
  memories: Memory[];
  collections: Collection[];
  onDeleted: (memory: Memory) => void;
}) {
  const { selection, select, goTo } = useTimeline();
  const refresh = useRefresh();
  const [editing, setEditing] = useState<string>();
  const close = () => {
    setEditing(undefined);
    select(null);
  };

  if (!selection) return null;
  const form = { collections, knownTags: tagsIn(memories) };

  if (selection.kind === "new") {
    return (
      <Panel
        key={selection.key}
        title="A new memory"
        subtitle="What do you want to remember?"
        onClose={close}
      >
        <MemoryForm
          {...form}
          defaults={selection.defaults}
          onSaved={async (memory) => {
            await refresh();
            select({ kind: "memory", id: memory.id });
            goTo(memory.startDate);
          }}
        />
      </Panel>
    );
  }

  if (selection.kind === "stack") {
    const stack = memories.filter(({ id }) => selection.ids.includes(id)).reverse();
    return (
      <Panel title={`${stack.length} memories`} subtitle="Kept close together" onClose={close}>
        <ul className="border-t border-rule">
          {stack.map((memory) => (
            <li key={memory.id} className="border-b border-rule">
              <button
                type="button"
                onClick={() => select({ kind: "memory", id: memory.id })}
                className="block w-full cursor-pointer px-1 py-3 text-left hover:bg-wash"
              >
                <span className="block font-hand text-xl leading-tight">{memoryDates(memory)}</span>
                <span className="block font-bold break-words">{memoryTitle(memory)}</span>
              </button>
            </li>
          ))}
        </ul>
      </Panel>
    );
  }

  const memory = memories.find(({ id }) => id === selection.id);
  if (!memory) return null;

  if (editing === memory.id) {
    return (
      <Panel
        key={`edit-${memory.id}`}
        title="Edit memory"
        subtitle={memoryTitle(memory)}
        onClose={() => setEditing(undefined)}
      >
        <MemoryForm
          {...form}
          memory={memory}
          onSaved={async () => {
            await refresh();
            setEditing(undefined);
          }}
        />
      </Panel>
    );
  }

  return (
    <Panel key={memory.id} title={memoryTitle(memory)} onClose={close}>
      <p className="-mt-3 flex items-center gap-2.5 font-hand text-2xl leading-tight">
        <Icon name="calendar" size={18} />
        {memoryDates(memory)}
      </p>
      <MemoryDetails
        memory={memory}
        collection={collections.find(({ id }) => id === memory.categoryId)}
      />
      <MemoryActions
        memory={memory}
        onEdit={() => setEditing(memory.id)}
        onDuplicated={(id) => {
          select({ kind: "memory", id });
          setEditing(id);
        }}
        onDeleted={() => {
          close();
          onDeleted(memory);
        }}
      />
    </Panel>
  );
}

function Panel({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Tells screen readers what opened, and lets the keyboard continue from here.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <aside
      aria-label="Inspector"
      onKeyDown={(event) => {
        // Escape in a dialog inside the panel closes only the dialog.
        if (event.key === "Escape" && !(event.target as HTMLElement).closest("dialog")) onClose();
      }}
      className="w-[417px] shrink-0 overflow-y-auto border-l border-rule bg-sheet px-8 pt-7 pb-10"
    >
      <div className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            ref={heading}
            tabIndex={-1}
            className="font-display text-[32px] leading-tight break-words outline-none"
          >
            {title}
          </h2>
          {subtitle && <p className="font-hand text-xl leading-tight break-words">{subtitle}</p>}
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="-mt-1 -mr-3 grid size-11 shrink-0 cursor-pointer place-items-center rounded-control hover:bg-wash"
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
    </aside>
  );
}
