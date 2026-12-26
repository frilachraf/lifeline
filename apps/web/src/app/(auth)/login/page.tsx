import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageTitle } from "@/components/page-title";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="mt-6 rounded-control border border-rule bg-paper p-4 text-sm">
      {children}
    </p>
  );
}

function NewLink() {
  return (
    <Link href="/forgot-password" className="font-bold underline underline-offset-4">
      ask for a new one
    </Link>
  );
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, link } = await searchParams;
  return (
    <>
      <PageTitle title="Welcome back" subtitle="Your pages are where you left them." />
      {link === "confirmed" && <Notice>Your email is confirmed. Sign in to start.</Notice>}
      {link === "other-browser" && (
        <Notice>
          Open that link in the browser where you asked for it, or <NewLink /> here.
        </Notice>
      )}
      {link === "expired" && (
        <Notice>
          That link has expired or was already used. Sign in, or <NewLink />.
        </Notice>
      )}
      <LoginForm next={typeof next === "string" ? next : undefined} />
      <p className="mt-6 text-center text-sm text-ink-soft">
        New here?{" "}
        <Link href="/signup" className="font-bold text-ink underline underline-offset-4">
          Start your archive
        </Link>
      </p>
    </>
  );
}
