import { useSyncExternalStore } from "react";

export const THEMES = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Match device" },
] as const;
export type Theme = (typeof THEMES)[number]["value"];

const listeners = new Set<() => void>();
const read = (): Theme =>
  THEMES.find(({ value }) => value === localStorage.getItem("theme"))?.value ?? "system";

export function applyTheme(theme: Theme = read()) {
  localStorage.setItem("theme", theme);
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  for (const listener of listeners) listener();
}

export function useTheme(): Theme {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, read);
}
