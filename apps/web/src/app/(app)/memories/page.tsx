import { MemoriesScreen, readMemoriesParams } from "@lifeline/features";
import type { Metadata } from "next";
import { getRepository } from "@/lib/repository";

export const metadata: Metadata = { title: "Memories" };

export default async function MemoriesPage({ searchParams }: PageProps<"/memories">) {
  const params = readMemoriesParams(await searchParams);
  const repository = await getRepository();
  const [memories, collections] = await Promise.all([
    repository.list(),
    repository.listCollections(),
  ]);
  return <MemoriesScreen memories={memories} collections={collections} params={params} />;
}
