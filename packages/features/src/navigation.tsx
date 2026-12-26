"use client";

import { Icon, type IconName } from "@lifeline/ui";
import { usePlatform } from "./platform";

interface Item {
  href: string;
  label: string;
  icon: IconName;
}

const ITEMS: Item[] = [
  { href: "/", label: "My timeline", icon: "timeline" },
  { href: "/calendar", label: "Calendar", icon: "calendar" },
  { href: "/memories", label: "Memories", icon: "notebook" },
  { href: "/photos", label: "Photo archive", icon: "photo" },
  { href: "/collections", label: "Collections", icon: "folder" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

function useCurrent() {
  const { path: pathname } = usePlatform();
  return (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** The list in the desktop sidebar. */
export function IndexNav() {
  const { Link } = usePlatform();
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

const BAR_ITEMS: Item[] = [
  { href: "/", label: "Timeline", icon: "timeline" },
  { href: "/calendar", label: "Calendar", icon: "calendar" },
  { href: "/memories/new", label: "Add memory", icon: "plus" },
  { href: "/photos", label: "Gallery", icon: "photo" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

/** The bar along the bottom of a phone, with the "+" from Figma in the middle. */
export function BottomNav() {
  const { Link } = usePlatform();
  const isCurrent = useCurrent();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-rule bg-sheet pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto flex max-w-lg">
        {BAR_ITEMS.map(({ href, icon, label }) => (
          <li key={href} className="flex-1">
            {href === "/memories/new" ? (
              <Link
                href={href}
                aria-label={label}
                className="mx-auto -mt-4 grid size-[55px] place-items-center rounded-full bg-ink text-sheet shadow-paper"
              >
                <Icon name={icon} size={26} />
              </Link>
            ) : (
              <Link
                href={href}
                aria-current={isCurrent(href) ? "page" : undefined}
                className="flex h-16 flex-col items-center justify-center gap-1 text-xs text-ink-soft aria-[current]:font-bold aria-[current]:text-ink"
              >
                <Icon name={icon} size={21} />
                {label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
