"use client";

import type { MemoryRepository } from "@lifeline/database";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  type ComponentProps,
  type ComponentType,
  createContext,
  type ReactNode,
  useContext,
  useState,
} from "react";

/** A file being written somewhere the person chose. */
export interface NewDownload {
  write: (chunk: Uint8Array) => Promise<void> | void;
  close: () => Promise<void> | void;
  abort: () => Promise<void> | void;
}

/** What the web app and the desktop app each do in their own way. */
export interface Platform {
  repository: MemoryRepository;
  /** An address the page can load for a stored file. */
  mediaUrl: (path: string) => string;
  Link: ComponentType<ComponentProps<"a"> & { href: string }>;
  navigate: (href: string, options?: { replace?: boolean }) => void;
  /** The current address, such as "/calendar". */
  path: string;
  /** Opens the full-size file, where a new browser tab is not how that works. */
  openFile?: (path: string) => void;
  /** The full content of a stored file. */
  readFile: (path: string) => Promise<Uint8Array>;
  /** Asks where to save a new file. Null when the person decides not to. */
  createFile: (name: string) => Promise<NewDownload | null>;
  /** Called after a change, for screens that are not kept up to date by queries. */
  refresh: () => void;
}

const PlatformContext = createContext<Platform | null>(null);

export function PlatformProvider({ value, children }: { value: Platform; children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          // By default nothing runs without a connection. The desktop app does not need
          // one, and on the web an honest error is better than a change that seems saved.
          queries: { staleTime: 30_000, networkMode: "always" },
          mutations: { networkMode: "always" },
        },
      }),
  );
  return (
    <PlatformContext value={value}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </PlatformContext>
  );
}

export function usePlatform(): Platform {
  const platform = useContext(PlatformContext);
  if (!platform) throw new Error("Missing PlatformProvider.");
  return platform;
}
