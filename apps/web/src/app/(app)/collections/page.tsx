import { CollectionsScreen } from "@lifeline/features";
import type { Metadata } from "next";
import { getRepository } from "@/lib/repository";

export const metadata: Metadata = { title: "Collections" };

export default async function CollectionsPage() {
  const repository = await getRepository();
  const [memories, collections] = await Promise.all([
    repository.list(),
    repository.listCollections(),
  ]);
  return <CollectionsScreen memories={memories} collections={collections} />;
}
