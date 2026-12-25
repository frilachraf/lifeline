import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { z } from "zod";
import { MemoryGrid } from "@/components/memory-link";
import { EmptyPage, Page } from "@/components/page";
import { listCollections, listMemories } from "@/lib/memories";

export const metadata: Metadata = { title: "Memories" };

export default async function MemoriesPage({ searchParams }: PageProps<"/memories">) {
  const collectionId = z.uuid().safeParse((await searchParams).collection).data;
  const [memories, collections] = await Promise.all([
    listMemories({ collectionId }),
    listCollections(),
  ]);
  const selected = collections.find((collection) => collection.id === collectionId);

  return (
    <Page
      title={selected?.name ?? "Memories"}
      subtitle={selected ? "Pages that belong together." : "Every page you have kept."}
    >
      {collections.length > 0 && (
        <nav aria-label="Filter by collection" className="mb-8 flex flex-wrap gap-2">
          <FilterLink current={!collectionId}>All</FilterLink>
          {collections.map(({ id, name }) => (
            <FilterLink key={id} collection={id} current={id === collectionId}>
              {name}
            </FilterLink>
          ))}
        </nav>
      )}
      {memories.length > 0 ? (
        <MemoryGrid memories={memories} />
      ) : (
        <EmptyPage title="Nothing here yet">
          {collectionId
            ? "No memories are in this collection."
            : "Your memories will be collected here."}
        </EmptyPage>
      )}
    </Page>
  );
}

function FilterLink({
  collection,
  current,
  children,
}: {
  collection?: string;
  current: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={{ pathname: "/memories", query: collection ? { collection } : {} }}
      aria-current={current ? "true" : undefined}
      className="inline-flex min-h-11 items-center rounded-control border border-rule bg-sheet px-4 text-sm hover:border-ink-soft aria-[current]:bg-wash aria-[current]:font-bold"
    >
      {children}
    </Link>
  );
}
