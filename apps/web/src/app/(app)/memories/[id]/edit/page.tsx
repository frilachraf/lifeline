import { memoryTitle, tagsIn } from "@lifeline/shared";
import type { Metadata, Route } from "next";
import { notFound } from "next/navigation";
import { MemoryEditor } from "@/components/memory-editor";
import { Page } from "@/components/page";
import { findMemory, getRepository } from "@/lib/repository";

export const metadata: Metadata = { title: "Edit memory" };

export default async function EditMemoryPage({ params }: PageProps<"/memories/[id]/edit">) {
  const memory = await findMemory((await params).id);
  if (!memory) notFound();
  const repository = await getRepository();
  const [memories, collections] = await Promise.all([
    repository.list(),
    repository.listCollections(),
  ]);
  return (
    <Page
      title="Edit memory"
      subtitle={memoryTitle(memory)}
      closeHref={`/memories/${memory.id}` as Route}
    >
      <div className="max-w-[440px]">
        <MemoryEditor memory={memory} collections={collections} knownTags={tagsIn(memories)} />
      </div>
    </Page>
  );
}
