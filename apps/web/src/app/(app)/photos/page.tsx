import type { Metadata } from "next";
import { MemoryGrid } from "@/components/memory-link";
import { EmptyPage, Page } from "@/components/page";
import { listMemories } from "@/lib/memories";

export const metadata: Metadata = { title: "Photo archive" };

export default async function PhotosPage() {
  const memories = await listMemories({ types: ["photo", "video"] });
  return (
    <Page title="Photo archive" subtitle="The moments you caught.">
      {memories.length > 0 ? (
        <MemoryGrid memories={memories} />
      ) : (
        <EmptyPage title="No photographs yet">Photo memories will be kept here.</EmptyPage>
      )}
    </Page>
  );
}
