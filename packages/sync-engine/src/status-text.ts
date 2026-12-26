import type { ArchiveStatus } from "./archive";

const changes = (count: number) => `${count} ${count === 1 ? "change" : "changes"}`;

/** One short line about the sync, the same in every app. `device` is "computer" or "phone". */
export function describeSync(status: ArchiveStatus, device: string): string {
  const { state, email, pending, problems } = status;
  if (state === "other-account") return "Signed in to another archive";
  if (!email) return `Only on this ${device}`;
  if (state === "signed-out") return "Sign in again to sync";
  if (problems > 0) return `${changes(problems)} couldn’t be synced`;
  if (state === "syncing") return "Syncing…";
  if (state === "offline") {
    return pending > 0 ? `Offline, ${changes(pending)} waiting` : "Offline";
  }
  return pending > 0 ? `${changes(pending)} waiting` : "Everything is synced";
}
