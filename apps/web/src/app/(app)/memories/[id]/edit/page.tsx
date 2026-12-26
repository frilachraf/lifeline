import { EditMemoryScreen } from "@lifeline/features";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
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
  return <EditMemoryScreen memory={memory} memories={memories} collections={collections} />;
}
