import { isLocalDate, tagsIn } from "@lifeline/shared";
import type { Metadata } from "next";
import { MemoryEditor } from "@/components/memory-editor";
import { Page } from "@/components/page";
import { getRepository } from "@/lib/repository";

export const metadata: Metadata = { title: "A new memory" };

export default async function NewMemoryPage({ searchParams }: PageProps<"/memories/new">) {
  const { date } = await searchParams;
  const repository = await getRepository();
  const [memories, collections] = await Promise.all([
    repository.list(),
    repository.listCollections(),
  ]);
  return (
    <Page title="A new memory" subtitle="What do you want to remember?" closeHref="/">
      <div className="max-w-[440px]">
        <MemoryEditor
          defaults={{ date: typeof date === "string" && isLocalDate(date) ? date : undefined }}
          collections={collections}
          knownTags={tagsIn(memories)}
        />
      </div>
    </Page>
  );
}
