import type { Route } from "next";

const PUBLIC_PATHS = ["/login", "/signup", "/forgot-password", "/auth/confirm"];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.includes(pathname);
}

/**
 * Only allows redirects to a path on this site. Without this check, a link such
 * as /login?next=https://evil.example could send someone away after signing in.
 */
export function safeRedirect(next: unknown): Route {
  if (typeof next !== "string" || !next.startsWith("/")) return "/";
  const base = "http://internal.invalid";
  if (!URL.canParse(next, base)) return "/";
  const url = new URL(next, base);
  if (url.origin !== base || url.pathname.startsWith("//")) return "/";
  return `${url.pathname}${url.search}` as Route;
}
