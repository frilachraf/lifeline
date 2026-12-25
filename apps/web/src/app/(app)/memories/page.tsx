import { filterMemories, isFiltering, MEMORY_TYPES, tagsIn } from "@lifeline/shared";
import { Button, SelectField, TextField } from "@lifeline/ui";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { z } from "zod";
import { UndoDelete } from "@/components/memory-actions";
import { MemoryGrid } from "@/components/memory-link";
import { EmptyPage, Page } from "@/components/page";
import { TYPE_LABELS } from "@/lib/labels";
import { getRepository } from "@/lib/repository";

export const metadata: Metadata = { title: "Memories" };

const optional = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);
const paramsSchema = z.object({
  q: optional(z.string()),
  collection: optional(z.uuid()),
  tag: optional(z.string().min(1)),
  type: optional(z.enum(MEMORY_TYPES)),
  favourites: optional(z.literal("on")),
  deleted: optional(z.uuid()),
});

export default async function MemoriesPage({ searchParams }: PageProps<"/memories">) {
  const params = paramsSchema.parse(await searchParams);
  const repository = await getRepository();
  const [all, collections] = await Promise.all([repository.list(), repository.listCollections()]);
  const filter = {
    text: params.q,
    collectionId: params.collection,
    tag: params.tag,
    type: params.type,
    favoritesOnly: params.favourites === "on",
  };
  const memories = filterMemories(all, filter);
  const collection = collections.find(({ id }) => id === params.collection);

  return (
    <Page
      title={collection?.name ?? "Memories"}
      subtitle={collection ? "Pages that belong together." : "Every page you have kept."}
    >
      {params.deleted && <UndoDelete id={params.deleted} />}
      {all.length > 0 && (
        // The key refills the boxes when the address changes in another way.
        <Form
          key={JSON.stringify(params)}
          action="/memories"
          role="search"
          className="mb-9 grid max-w-4xl grid-cols-2 items-end gap-3 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]"
        >
          <TextField
            label="Search"
            name="q"
            type="search"
            placeholder="Words, tags or a date"
            defaultValue={params.q}
            className="col-span-2 lg:col-span-1"
          />
          <SelectField label="Collection" name="collection" defaultValue={params.collection}>
            <option value="">Any</option>
            {collections.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Tag" name="tag" defaultValue={params.tag}>
            <option value="">Any</option>
            {tagsIn(all).map((tag) => (
              <option key={tag}>{tag}</option>
            ))}
          </SelectField>
          <SelectField label="Kind" name="type" defaultValue={params.type}>
            <option value="">Any</option>
            {MEMORY_TYPES.map((type) => (
              <option key={type} value={type}>
                {TYPE_LABELS[type]}
              </option>
            ))}
          </SelectField>
          <Button type="submit" className="h-[47px]!">
            Search
          </Button>
          <label className="col-span-full flex min-h-11 w-fit cursor-pointer items-center gap-3 text-[15px]">
            <input
              type="checkbox"
              name="favourites"
              defaultChecked={filter.favoritesOnly}
              className="size-5 accent-ink"
            />
            Only favourites
          </label>
        </Form>
      )}
      {isFiltering(filter) && (
        <p className="mb-6 text-[15px]" role="status">
          {memories.length} of {all.length} memories.{" "}
          <Link href="/memories" className="font-bold underline underline-offset-4">
            Show all
          </Link>
        </p>
      )}
      {memories.length > 0 ? (
        <MemoryGrid memories={memories} />
      ) : all.length > 0 ? (
        <EmptyPage title="Nothing matches">Try fewer words, or show all your memories.</EmptyPage>
      ) : (
        <EmptyPage title="Nothing here yet">
          <Link href="/memories/new" className="font-bold text-ink underline underline-offset-4">
            Add your first memory
          </Link>
        </EmptyPage>
      )}
    </Page>
  );
}
