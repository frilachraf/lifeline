import type { Platform } from "@lifeline/features";
import { useSyncExternalStore } from "react";

// The address lives in the history, so the mouse's back button works, and
// reloading the window stays on the same screen.

const listeners = new Set<() => void>();
let current = readState();

function readState(): string {
  const href = (history.state as { href?: unknown } | null)?.href;
  return typeof href === "string" ? href : "/";
}

window.addEventListener("popstate", ({ state }) => {
  // A link within the page, such as "Skip to content", has no state of its own.
  if (!state) return history.replaceState({ href: current }, "");
  current = readState();
  for (const listener of listeners) listener();
});

export const navigate: Platform["navigate"] = (href, options) => {
  if (options?.replace) history.replaceState({ href }, "");
  else history.pushState({ href }, "");
  const isOtherPage = href.split("?")[0] !== current.split("?")[0];
  current = href;
  for (const listener of listeners) listener();
  if (isOtherPage) window.scrollTo(0, 0);
};

export function useLocation() {
  const href = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
  const { pathname, searchParams } = new URL(href, "http://app");
  return { path: pathname, params: Object.fromEntries(searchParams) };
}

export const Link: Platform["Link"] = ({ href, onClick, ...props }) => (
  <a
    {...props}
    href={href}
    onClick={(event) => {
      onClick?.(event);
      if (event.defaultPrevented) return;
      event.preventDefault();
      navigate(href);
    }}
  />
);
