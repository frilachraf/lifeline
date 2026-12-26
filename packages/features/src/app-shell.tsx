"use client";

import { Icon, Sticker, Wordmark } from "@lifeline/ui";
import type { ReactNode } from "react";
import { BottomNav, IndexNav } from "./navigation";
import { SearchLink } from "./page";
import { usePlatform } from "./platform";
import { TimelineIndex } from "./timeline-index";

/** The sidebar on wide screens, the bar along the bottom on phones, and the page between. */
export function AppShell({ children, status }: { children: ReactNode; status?: ReactNode }) {
  const { Link, path } = usePlatform();
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[224px_minmax(0,1fr)]">
      <a
        href="#content"
        className="sr-only z-50 rounded-control bg-ink px-4 py-3 text-sm font-bold text-sheet focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-rule px-4 py-7 lg:flex">
        <Link href="/" className="px-2">
          <Wordmark />
        </Link>
        <p className="mt-3 px-2 text-[11px] font-bold tracking-[0.2em] whitespace-nowrap uppercase">
          Personal archive
        </p>
        <p className="mx-2 mt-5 mb-3 border-t border-rule pt-4 font-hand text-2xl leading-tight">
          the index
        </p>
        <IndexNav />
        {path === "/" && <TimelineIndex />}
        <div className="mx-2 mt-auto pt-6">
          {status}
          <p className="flex items-center gap-2 border-t border-rule pt-4 font-hand text-lg whitespace-nowrap">
            <Sticker name="spark" size={18} />
            made of little moments
          </p>
        </div>
      </aside>
      <div className="flex min-h-dvh flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
        <section
          aria-label="Lifeline"
          className="flex items-center justify-between pt-4 pr-2.5 pb-1 pl-[22px] lg:hidden"
        >
          <Link href="/" className="flex items-center gap-3">
            <Icon name="notebook" />
            <span className="font-hand text-[37px] leading-none">lifeline.</span>
          </Link>
          <SearchLink />
        </section>
        {children}
      </div>
      <BottomNav />
    </div>
  );
}
