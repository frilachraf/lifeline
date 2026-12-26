"use client";

import { groupByMonth, type Memory, memoryDates, memoryTitle, stickerOf } from "@lifeline/shared";
import { Icon, Sticker } from "@lifeline/ui";
import { useEffect, useRef, useState } from "react";
import { useCoverUrl } from "./media";
import { usePlatform } from "./platform";

const PAGE = 60;

/** The phone's own timeline: newest first, by year and month, with large photographs. */
export function VerticalTimeline({ memories }: { memories: Memory[] }) {
  const [count, setCount] = useState(PAGE);
  const sentinel = useRef<HTMLDivElement>(null);
  const hasMore = count < memories.length;

  // biome-ignore lint/correctness/useExhaustiveDependencies: observed again after each page, in case the end is still in view
  useEffect(() => {
    if (!sentinel.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => entry?.isIntersecting && setCount((current) => current + PAGE),
      { rootMargin: "1200px" },
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [count, hasMore]);

  return (
    <div className="ml-1 border-l border-ink">
      {groupByMonth(memories.slice(0, count)).map(({ year, months }) => (
        <section key={year} aria-labelledby={`year-${year}`} className="relative pb-6 pl-5">
          <span
            aria-hidden="true"
            className="absolute top-3 -left-[4.5px] size-2 rounded-full border border-ink bg-sheet"
          />
          <h2 id={`year-${year}`} className="font-display text-[31px] leading-tight">
            {year}
          </h2>
          {months.map(({ key, name, memories }) => (
            <section key={key} aria-label={`${name} ${year}`} className="pt-2 pb-5">
              <h3 className="mb-3 font-hand text-2xl leading-tight">{name}</h3>
              <ul className="space-y-7">
                {memories.map((memory) => (
                  <li
                    key={memory.id}
                    className="[contain-intrinsic-size:auto_220px] [content-visibility:auto]"
                  >
                    <MemoryEntry memory={memory} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </section>
      ))}
      {hasMore && <div ref={sentinel} className="h-24" />}
    </div>
  );
}

function MemoryEntry({ memory }: { memory: Memory }) {
  const { Link } = usePlatform();
  const cover = useCoverUrl(memory);
  const sticker = stickerOf(memory);
  return (
    <Link
      href={`/memories/${memory.id}`}
      className="block rounded-action border border-rule bg-sheet p-3 shadow-paper"
    >
      {cover && (
        // biome-ignore lint/performance/noImgElement: private and already small
        <img
          src={cover}
          alt=""
          loading="lazy"
          className="mb-3 aspect-[4/3] w-full rounded-photo bg-wash object-cover"
        />
      )}
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-[13px] text-ink-soft">{memoryDates(memory)}</span>
          <span className="mt-0.5 block text-lg leading-snug font-bold break-words">
            {memoryTitle(memory)}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {sticker && <Sticker name={sticker} size={30} />}
          {memory.isFavorite && (
            <>
              <Icon name="heart" size={18} />
              <span className="sr-only">Favourite</span>
            </>
          )}
        </span>
      </span>
      {memory.title && memory.description && (
        <span className="mt-1.5 line-clamp-6 text-base leading-relaxed break-words whitespace-pre-line">
          {memory.description}
        </span>
      )}
    </Link>
  );
}
