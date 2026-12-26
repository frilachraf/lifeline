import { MemoryScreen } from "@lifeline/features";
import { memoryTitle } from "@lifeline/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findMemory, getRepository } from "@/lib/repository";

export async function generateMetadata({ params }: PageProps<"/memories/[id]">): Promise<Metadata> {
  const memory = await findMemory((await params).id);
  return { title: memory ? memoryTitle(memory) : "Not found" };
}

export default async function MemoryPage({ params }: PageProps<"/memories/[id]">) {
  const memory = await findMemory((await params).id);
  if (!memory) notFound();
  const collections = memory.categoryId ? await (await getRepository()).listCollections() : [];

  return <MemoryScreen memory={memory} collections={collections} />;
}
