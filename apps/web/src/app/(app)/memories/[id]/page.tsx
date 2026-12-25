import { memoryDates, memoryTitle } from "@lifeline/shared";
import { Icon, MemoryCard } from "@lifeline/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getMemory, listCollections } from "@/lib/memories";

const loadMemory = cache(getMemory);

export async function generateMetadata({ params }: PageProps<"/memories/[id]">): Promise<Metadata> {
  const memory = await loadMemory((await params).id);
  return { title: memory ? memoryTitle(memory) : "Not found" };
}

export default async function MemoryPage({ params }: PageProps<"/memories/[id]">) {
  const memory = await loadMemory((await params).id);
  if (!memory) notFound();
  const collection = memory.categoryId
    ? (await listCollections()).find(({ id }) => id === memory.categoryId)
    : undefined;
  const isPhoto = memory.type === "photo" || memory.type === "video";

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
        {memory.isFavorite && (
          <p className="mt-3 flex items-center gap-2.5 text-sm">
            <Icon name="heart" size={18} />
            Favourite
          </p>
        )}
        {isPhoto && <MemoryCard memory={{ ...memory, isFavorite: false }} className="mt-9" />}
        {memory.description && (
          <p className="mt-7 leading-relaxed break-words whitespace-pre-wrap">
            {memory.description}
          </p>
        )}
        {collection && (
          <Link
            href={{ pathname: "/memories", query: { collection: collection.id } }}
            className="mt-8 flex min-h-11 items-center gap-2.5 border-t border-rule pt-4 text-sm hover:underline"
          >
            <Icon name="folder" size={18} />
            {collection.name}
          </Link>
        )}
      </article>
    </main>
  );
}
