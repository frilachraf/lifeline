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
  /** Called after a change, for screens that are not kept up to date by queries. */
  refresh: () => void;
}

const PlatformContext = createContext<Platform | null>(null);

export function PlatformProvider({ value, children }: { value: Platform; children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } }),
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
