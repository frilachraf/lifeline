import type { Metadata } from "next";
import { MemoryGrid } from "@/components/memory-link";
import { EmptyPage, Page } from "@/components/page";
import { getRepository } from "@/lib/repository";

export const metadata: Metadata = { title: "Photo archive" };

export default async function PhotosPage() {
  const memories = (await (await getRepository()).list()).filter(
    ({ type, attachments }) => attachments.length > 0 || type === "photo" || type === "video",
  );
  return (
    <Page title="Photo archive" subtitle="The moments you caught.">
      {memories.length > 0 ? (
        <MemoryGrid memories={memories} />
      ) : (
        <EmptyPage title="No photographs yet">
          Memories with photographs or videos are kept here.
        </EmptyPage>
      )}
    </Page>
  );
}
