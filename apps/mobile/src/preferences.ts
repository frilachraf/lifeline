import type { Archive } from "@lifeline/sync-engine";
import * as Notifications from "expo-notifications";

export const THEMES = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "unspecified", label: "Match device" },
] as const;
export type Theme = (typeof THEMES)[number]["value"];

export async function readTheme(archive: Archive): Promise<Theme> {
  const saved = await archive.store.meta("theme");
  return THEMES.find(({ value }) => value === saved)?.value ?? "unspecified";
}

const CHANNEL = "reminders";

export async function hasReminder(): Promise<boolean> {
  return (await Notifications.getAllScheduledNotificationsAsync()).length > 0;
}

/** Every evening at eight, made on this phone. False when Android does not allow it. */
export async function setReminder(isOn: boolean): Promise<boolean> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!isOn) return true;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: "Evening reminder",
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return false;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "What will you remember from today?",
      body: "A few words are enough.",
      data: { url: "/quick-add" },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: 20,
      minute: 0,
      channelId: CHANNEL,
    },
  });
  return true;
}
