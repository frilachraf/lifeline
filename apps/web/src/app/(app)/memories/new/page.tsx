import { NewMemoryScreen, readDate } from "@lifeline/features";
import type { Metadata } from "next";
import { getRepository } from "@/lib/repository";

export const metadata: Metadata = { title: "A new memory" };

export default async function NewMemoryPage({ searchParams }: PageProps<"/memories/new">) {
  const date = readDate((await searchParams).date);
  const repository = await getRepository();
  const [memories, collections] = await Promise.all([
    repository.list(),
    repository.listCollections(),
  ]);
  return <NewMemoryScreen date={date} memories={memories} collections={collections} />;
}
