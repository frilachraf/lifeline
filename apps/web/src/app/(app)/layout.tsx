import { AppShell } from "@lifeline/features";
import type { ReactNode } from "react";
import { WebPlatform } from "@/components/web-platform";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <WebPlatform>
      <AppShell>{children}</AppShell>
    </WebPlatform>
  );
}
