"use client";

import { useSyncExternalStore } from "react";

/** Undefined on the server, where the size of the screen is not known. */
function useMedia(query: string): boolean | undefined {
  return useSyncExternalStore<boolean | undefined>(
    (onChange) => {
      const media = matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => matchMedia(query).matches,
    () => undefined,
  );
}

/** Matches Tailwind's `lg`, where the sidebar appears. */
export const useIsWide = () => useMedia("(min-width: 64rem)");

export function scrollBehavior(): ScrollBehavior {
  return matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}
