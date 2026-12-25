"use client";

import { Icon, type IconName } from "@lifeline/ui";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

interface Item {
  href: Route;
  label: string;
  icon: IconName;
  /** Shorter name for the phone bar. Items without one are not in it. */
  short?: string;
}

const ITEMS: Item[] = [
  { href: "/", label: "My timeline", icon: "timeline", short: "Timeline" },
  { href: "/calendar", label: "Calendar", icon: "calendar", short: "Calendar" },
  { href: "/memories", label: "Memories", icon: "notebook", short: "Memories" },
  { href: "/photos", label: "Photo archive", icon: "photo", short: "Photos" },
  { href: "/collections", label: "Collections", icon: "folder" },
  { href: "/settings", label: "Settings", icon: "settings", short: "Settings" },
];

function useCurrent() {
  const pathname = usePathname();
  return (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** The list in the desktop sidebar. */
export function IndexNav() {
  const isCurrent = useCurrent();
  return (
    <nav aria-label="The index">
      <ul className="space-y-[5px]">
        {ITEMS.map(({ href, label, icon }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={isCurrent(href) ? "page" : undefined}
              className="flex h-11 items-center gap-2 rounded-action border border-transparent px-3 text-sm hover:bg-paper aria-[current]:border-rule aria-[current]:bg-wash aria-[current]:font-bold"
            >
              <Icon name={icon} size={19} />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The bar along the bottom of a phone. */
export function BottomNav() {
  const isCurrent = useCurrent();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-rule bg-sheet pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto flex max-w-lg">
        {ITEMS.map(
          ({ href, icon, short }) =>
            short && (
              <li key={href} className="flex-1">
                <Link
                  href={href}
                  aria-current={isCurrent(href) ? "page" : undefined}
                  className="flex h-16 flex-col items-center justify-center gap-1 text-xs text-ink-soft aria-[current]:font-bold aria-[current]:text-ink"
                >
                  <Icon name={icon} size={21} />
                  {short}
                </Link>
              </li>
            ),
        )}
      </ul>
    </nav>
  );
}
