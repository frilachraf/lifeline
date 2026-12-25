import type { Metadata } from "next";
import { CollectionManager } from "@/components/collection-manager";
import { Page } from "@/components/page";
import { getRepository } from "@/lib/repository";

export const metadata: Metadata = { title: "Collections" };

export default async function CollectionsPage() {
  const repository = await getRepository();
  const [memories, collections] = await Promise.all([
    repository.list(),
    repository.listCollections(),
  ]);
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
