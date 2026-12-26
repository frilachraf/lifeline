"use client";

import { Icon } from "@lifeline/ui";
import type { ReactNode } from "react";
import { usePlatform } from "./platform";

const ADD =
  "inline-flex h-11 cursor-pointer items-center gap-2 rounded-control border border-rule bg-sheet px-3 text-sm font-bold hover:border-ink-soft";

/** Header and paper board shared by every signed-in page. */
export function Page({
  title,
  subtitle,
  children,
  footer,
  closeHref,
  onAdd,
  isFlush = false,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Shows a close button that leads here, in place of search and "Add memory". */
  closeHref?: string;
  /** Adds a memory without leaving the page. */
  onAdd?: () => void;
  /** Gives the content the whole board, without margins or scrolling. */
  isFlush?: boolean;
}) {
  const { Link } = usePlatform();
  const addMemory = (
    <>
      <Icon name="plus" />
      Add memory
    </>
  );
  return (
    <>
      <header className="relative border-b border-rule px-[22px] pb-2 lg:px-10 lg:pt-9">
        <p className="hidden text-[11px] font-bold tracking-[0.25em] uppercase lg:block">
          The memory notebook
        </p>
        <h1 className="font-display text-[42px] leading-tight break-words text-balance lg:mt-3 lg:text-[60px]">
          {title}
        </h1>
        <p className="font-hand text-[22px] leading-tight break-words lg:text-2xl">{subtitle}</p>
        {closeHref ? (
          <Link
            href={closeHref}
            aria-label="Close"
            className="absolute top-1 right-2.5 grid size-11 place-items-center rounded-control bg-sheet hover:bg-wash lg:top-5 lg:right-9"
          >
            <Icon name="close" />
          </Link>
        ) : (
          <div className="absolute top-5 right-10 hidden items-center gap-1 lg:flex">
            <SearchLink />
            {onAdd ? (
              <button type="button" onClick={onAdd} className={ADD}>
                {addMemory}
              </button>
            ) : (
              <Link href="/memories/new" className={ADD}>
                {addMemory}
              </Link>
            )}
          </div>
        )}
      </header>
      {isFlush ? (
        <main id="content" className="relative min-h-[580px] flex-1 bg-paper">
          <div className="absolute inset-0 flex">{children}</div>
        </main>
      ) : (
        <main id="content" className="flex-1 px-[22px] py-6 lg:bg-paper lg:px-10 lg:py-8">
          {children}
        </main>
      )}
      {footer && (
        <footer className="hidden items-center justify-between border-t border-rule px-10 py-2.5 text-[13px] lg:flex">
          {footer}
          <span className="font-hand text-[19px] leading-none">a life in little pieces</span>
        </footer>
      )}
    </>
  );
}

export function SearchLink() {
  const { Link } = usePlatform();
  return (
    <Link
      href="/memories"
      aria-label="Search memories"
      className="grid size-11 place-items-center rounded-control hover:bg-wash"
    >
      <Icon name="search" />
    </Link>
  );
}

export function EmptyPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-sm py-12 text-center">
      <p className="font-hand text-[28px] leading-tight">{title}</p>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{children}</p>
    </div>
  );
}
