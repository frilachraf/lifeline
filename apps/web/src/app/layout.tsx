import "@lifeline/ui/marks.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Caveat, DM_Sans, Fraunces } from "next/font/google";
import type { ReactNode } from "react";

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

export const viewport: Viewport = { themeColor: "#fdfdfd" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${dmSans.variable} ${caveat.variable}`}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
