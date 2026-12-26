"use client";

import { type Platform, PlatformProvider } from "@lifeline/features";
import type { Route } from "next";
import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useMemo } from "react";
import { browserRepository } from "@/lib/browser-repository";

const Link: Platform["Link"] = ({ href, ...props }) => <NextLink href={href as Route} {...props} />;

/** Connects the shared screens to Next.js and to Supabase in the browser. */
export function WebPlatform({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const platform = useMemo<Platform>(
    () => ({
      path,
      // Only used by event handlers, so the server never needs it.
      get repository() {
        return browserRepository();
      },
      // See app/media/[...path]/route.ts.
      mediaUrl: (file) => `/media/${file}`,
      Link,
      navigate: (href, options) =>
        options?.replace ? router.replace(href as Route) : router.push(href as Route),
      refresh: () => router.refresh(),
    }),
    [path, router],
  );
  return <PlatformProvider value={platform}>{children}</PlatformProvider>;
}
