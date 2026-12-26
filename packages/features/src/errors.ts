import { ConflictError } from "@lifeline/database";

/** What to tell the person when a change could not be saved. */
export function saveProblem(error: unknown): string {
  console.error(error);
  if (error instanceof ConflictError) {
    return "This memory was changed somewhere else. Copy anything you want to keep, then reload the page.";
  }
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return "You’re offline. Nothing you typed is lost, so try again when you’re connected.";
  }
  return "We couldn’t save that. Nothing you typed is lost, so please try again.";
}
