import { Icon } from "@lifeline/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyPage, Page } from "@/components/page";
import { listCollections } from "@/lib/memories";

export const metadata: Metadata = { title: "Collections" };

export default async function CollectionsPage() {
  const collections = await listCollections();
  return (
    <Page title="Collections" subtitle="Pages that belong together.">
      {collections.length > 0 ? (
        <ul className="max-w-2xl border-t border-rule">
          {collections.map(({ id, name, memoryCount }) => (
            <li key={id} className="border-b border-rule">
              <Link
                href={{ pathname: "/memories", query: { collection: id } }}
                className="flex min-h-14 items-center gap-3 py-3 text-[15px] hover:underline"
              >
                <Icon name="folder" />
                <span className="min-w-0 font-bold break-words">{name}</span>
                <span className="ml-auto shrink-0 font-hand text-[21px]">
                  {memoryCount} {memoryCount === 1 ? "memory" : "memories"}
                </span>
                <Icon name="right" size={17} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyPage title="No collections yet">
          Collections gather memories that belong together, such as trips or school years.
        </EmptyPage>
      )}
    </Page>
  );
}
