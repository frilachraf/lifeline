import type { ReactNode } from "react";

/** Header and paper board shared by every signed-in page. */
export function Page({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <>
      <header className="border-b border-rule px-[22px] pb-2 lg:px-10 lg:pt-9">
        <p className="hidden text-[11px] font-bold tracking-[0.25em] uppercase lg:block">
          The memory notebook
        </p>
        <h1 className="font-display text-[42px] leading-tight break-words text-balance lg:mt-3 lg:text-[60px]">
          {title}
        </h1>
        <p className="font-hand text-[22px] leading-tight lg:text-2xl">{subtitle}</p>
      </header>
      <main id="content" className="flex-1 px-[22px] py-6 lg:bg-paper lg:px-10 lg:py-8">
        {children}
      </main>
      {footer && (
        <footer className="hidden items-center justify-between border-t border-rule px-10 py-2.5 text-[13px] lg:flex">
          {footer}
          <span className="font-hand text-[19px] leading-none">a life in little pieces</span>
        </footer>
      )}
    </>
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
