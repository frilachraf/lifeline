"use client";

import { parseLocalDate, tagsIn, today } from "@lifeline/shared";
import { useCollections, useMemories } from "./queries";
import { useTimeline } from "./timeline-store";

const ITEM =
  "flex min-h-8 w-full cursor-pointer items-center justify-between gap-2 rounded-control px-3 text-left text-sm hover:bg-paper aria-pressed:bg-wash aria-pressed:font-bold";

/** The part of the sidebar that belongs to the timeline: years, collections and tags. */
export function TimelineIndex() {
  const { data: memories = [] } = useMemories();
  const { data: collections = [] } = useCollections();
  const { filter, setFilter, goTo } = useTimeline();

  const years = new Map<string, number>();
  for (const { startDate } of memories) {
    const year = startDate.slice(0, 4);
    years.set(year, (years.get(year) ?? 0) + 1);
  }
  const tags = tagsIn(memories);
  if (memories.length === 0) return null;

  return (
    <div className="mt-5 space-y-5 border-t border-rule pt-4">
      <IndexSection title="years">
        {[...years]
          .sort(([a], [b]) => b.localeCompare(a))
          .map(([year, count]) => (
            <li key={year}>
              <button
                type="button"
                className={ITEM}
                onClick={() =>
                  goTo(year === today().slice(0, 4) ? today() : parseLocalDate(`${year}-07-01`))
                }
              >
                {year}
                <span className="text-ink-soft">
                  {count}
                  <span className="sr-only"> {count === 1 ? "memory" : "memories"}</span>
                </span>
              </button>
            </li>
          ))}
      </IndexSection>
      {collections.length > 0 && (
        <IndexSection title="collections">
          {collections.map(({ id, name }) => (
            <li key={id}>
              <button
                type="button"
                className={ITEM}
                aria-pressed={filter.collectionId === id}
                onClick={() =>
                  setFilter({ collectionId: filter.collectionId === id ? undefined : id })
                }
              >
                <span className="truncate">{name}</span>
              </button>
            </li>
          ))}
        </IndexSection>
      )}
      {tags.length > 0 && (
        <IndexSection title="tags">
          {tags.map((tag) => (
            <li key={tag}>
              <button
                type="button"
                className={ITEM}
                aria-pressed={filter.tag === tag}
                onClick={() => setFilter({ tag: filter.tag === tag ? undefined : tag })}
              >
                <span className="truncate">{tag}</span>
              </button>
            </li>
          ))}
        </IndexSection>
      )}
    </div>
  );
}

function IndexSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="mb-1 px-3 font-hand text-xl leading-tight">{title}</h2>
      <ul className="max-h-48 overflow-y-auto">{children}</ul>
    </section>
  );
}
