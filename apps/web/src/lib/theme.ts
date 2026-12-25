import "server-only";
import { cookies } from "next/headers";
import { z } from "zod";

export const themeSchema = z.enum(["light", "dark", "system"]);
export type Theme = z.infer<typeof themeSchema>;

export const THEME_COOKIE = "theme";

/**
 * The theme lives in a cookie so that the first HTML already has the right
 * colours. It is a choice for this browser, not for the account.
 */
export async function getTheme(): Promise<Theme> {
  const value = (await cookies()).get(THEME_COOKIE)?.value;
  return themeSchema.catch("system").parse(value);
}
