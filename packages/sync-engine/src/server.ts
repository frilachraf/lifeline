import { z } from "zod";

/** The Supabase project that holds the online copy. Both values are public. */
export interface Server {
  url: string;
  key: string;
}

const PRIVATE_HOST =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[\w-]+\.local)$/;

function isSafe(value: string): boolean {
  // Not URL(), whose version in React Native is incomplete.
  const [, protocol, host] = /^(https?):\/\/([^/:?#@\s]+)(:\d+)?$/.exec(value) ?? [];
  // Without encryption, a password would be readable by anyone on the way.
  return protocol === "https" || (protocol === "http" && PRIVATE_HOST.test(host ?? ""));
}

export const serverSchema = z.object({
  url: z
    .string()
    .trim()
    .transform((value) => value.replace(/\/+$/, ""))
    .refine(isSafe, { error: "Enter an address that starts with https://." }),
  key: z
    .string()
    .trim()
    .min(1, { error: "Enter the publishable key." })
    // A key with full access must never be typed into an app.
    .refine((key) => !key.startsWith("sb_secret_") && !isServiceRole(key), {
      error: "This is a secret key. Use the publishable key instead.",
    }),
});

function isServiceRole(key: string): boolean {
  const payload = key.split(".")[1];
  if (!payload) return false;
  try {
    return atob(payload.replace(/-/g, "+").replace(/_/g, "/")).includes("service_role");
  } catch {
    return false;
  }
}
