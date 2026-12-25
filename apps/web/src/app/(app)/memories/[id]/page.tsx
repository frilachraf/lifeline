import { memoryDates, memoryTitle } from "@lifeline/shared";
import { Icon } from "@lifeline/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MemoryActions } from "@/components/memory-actions";
import { MemoryDetails } from "@/components/memory-details";
import { findMemory, getRepository } from "@/lib/repository";

export async function generateMetadata({ params }: PageProps<"/memories/[id]">): Promise<Metadata> {
  const memory = await findMemory((await params).id);
  return { title: memory ? memoryTitle(memory) : "Not found" };
}

export default async function MemoryPage({ params }: PageProps<"/memories/[id]">) {
  const memory = await findMemory((await params).id);
  if (!memory) notFound();
  const collections = memory.categoryId ? await (await getRepository()).listCollections() : [];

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
        <MemoryActions memory={memory} />
      </article>
    </main>
  );
}
