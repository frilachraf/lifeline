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
      readFile: async (file) => {
        const response = await fetch(`/media/${file}`);
        if (!response.ok) throw new Error("A photograph could not be read. Please try again.");
        return new Uint8Array(await response.arrayBuffer());
      },
      createFile: async (name) => {
        // The browser keeps a large Blob on disk, and nothing is saved unless it is complete.
        let content = new Blob();
        return {
          write: (chunk) => {
            content = new Blob([content, new Uint8Array(chunk)], { type: "application/zip" });
          },
          close: () => {
            const link = document.createElement("a");
            link.href = URL.createObjectURL(content);
            link.download = name;
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
          },
          abort: () => {},
        };
      },
      Link,
      navigate: (href, options) =>
        options?.replace ? router.replace(href as Route) : router.push(href as Route),
      refresh: () => router.refresh(),
    }),
    [path, router],
  );
  return <PlatformProvider value={platform}>{children}</PlatformProvider>;
}
