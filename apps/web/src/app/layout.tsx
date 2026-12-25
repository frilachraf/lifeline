import "@lifeline/ui/marks.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Caveat, DM_Sans, Fraunces } from "next/font/google";
import type { ReactNode } from "react";
import { getTheme } from "@/lib/theme";

const fraunces = Fraunces({
  subsets: ["latin", "latin-ext"],
  axes: ["SOFT", "WONK"],
  variable: "--font-fraunces",
});
const dmSans = DM_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-dm-sans" });
const caveat = Caveat({ subsets: ["latin", "latin-ext"], variable: "--font-caveat" });

export const metadata: Metadata = {
  title: { default: "Lifeline", template: "%s · Lifeline" },
  description: "Preserve your life, one memory at a time.",
  robots: { index: false, follow: false },
};

/** The browser's own bars use the same colour as --color-sheet. */
export async function generateViewport(): Promise<Viewport> {
  const [light, dark] = ["#fdfdfd", "#1e1e1e"];
  const theme = await getTheme();
  if (theme !== "system") return { themeColor: theme === "dark" ? dark : light };
  return {
    themeColor: [
      { media: "(prefers-color-scheme: light)", color: light },
      { media: "(prefers-color-scheme: dark)", color: dark },
    ],
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = await getTheme();
  return (
    <html
      lang="en"
      data-theme={theme === "system" ? undefined : theme}
      className={`${fraunces.variable} ${dmSans.variable} ${caveat.variable}`}
    >
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
