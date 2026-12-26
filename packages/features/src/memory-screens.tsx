"use client";

import {
  type Collection,
  type LocalDate,
  type Memory,
  memoryDates,
  memoryTitle,
  tagsIn,
} from "@lifeline/shared";
import { Icon } from "@lifeline/ui";
import { CollectionManager } from "./collection-manager";
import { MemoryPageActions } from "./memory-actions";
import { MemoryDetails } from "./memory-details";
import { MemoryEditor } from "./memory-editor";
import { MemoryGrid } from "./memory-link";
import { EmptyPage, Page } from "./page";
import { usePlatform } from "./platform";

interface Archive {
  memories: Memory[];
  collections: Collection[];
}

export function MemoryScreen({
  memory,
  collections,
}: {
  memory: Memory;
  collections: Collection[];
}) {
  const { Link } = usePlatform();
  return (
    <main id="content" className="flex-1 px-[22px] py-4 lg:bg-paper lg:px-10 lg:py-9">
      <article className="mx-auto max-w-[460px] lg:border lg:border-rule lg:bg-sheet lg:p-8 lg:shadow-paper">
        <Link
          href="/memories"
          className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm text-ink-soft hover:text-ink"
        >
          <Icon name="left" size={17} />
          All memories
        </Link>
        <h1 className="mt-2 font-display text-[32px] leading-tight break-words">
          {memoryTitle(memory)}
        </h1>
        <p className="mt-3 flex items-center gap-2.5 font-hand text-2xl leading-tight">
          <Icon name="calendar" size={18} />
          {memoryDates(memory)}
        </p>
        <MemoryDetails
          memory={memory}
          collection={collections.find(({ id }) => id === memory.categoryId)}
        />
        <MemoryPageActions memory={memory} />
      </article>
    </main>
  );
}

export function NewMemoryScreen({ memories, collections, date }: Archive & { date?: LocalDate }) {
  return (
    <Page title="A new memory" subtitle="What do you want to remember?" closeHref="/">
      <div className="max-w-[440px]">
        <MemoryEditor defaults={{ date }} collections={collections} knownTags={tagsIn(memories)} />
      </div>
    </Page>
  );
}

export function EditMemoryScreen({ memory, memories, collections }: Archive & { memory: Memory }) {
  return (
    <Page title="Edit memory" subtitle={memoryTitle(memory)} closeHref={`/memories/${memory.id}`}>
      <div className="max-w-[440px]">
        <MemoryEditor memory={memory} collections={collections} knownTags={tagsIn(memories)} />
      </div>
    </Page>
  );
}

export function PhotosScreen({ memories: all }: { memories: Memory[] }) {
  const memories = all.filter(
    ({ type, attachments }) => attachments.length > 0 || type === "photo" || type === "video",
  );
  return (
    <Page title="Photo archive" subtitle="The moments you caught.">
      {memories.length > 0 ? (
        <MemoryGrid memories={memories} />
      ) : (
        <EmptyPage title="No photographs yet">
          Memories with photographs or videos are kept here.
        </EmptyPage>
      )}
    </Page>
  );
}

export function CollectionsScreen({ memories, collections }: Archive) {
  return (
    <Page title="Collections" subtitle="Pages that belong together.">
      <CollectionManager
        collections={collections.map((collection) => ({
          ...collection,
          memoryCount: memories.filter(({ categoryId }) => categoryId === collection.id).length,
        }))}
      />
    </Page>
  );
}
