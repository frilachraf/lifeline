import type { LocalDate } from "@lifeline/shared";
import type { LocalProfile } from "./engine";
import type { LocalStore } from "./store";

export async function getLocalProfile(
  store: LocalStore,
): Promise<{ fullName: string; birthday: LocalDate | null }> {
  const profile = JSON.parse((await store.meta("profile")) ?? "null") as LocalProfile | null;
  return {
    fullName: profile?.full_name ?? "",
    birthday: (profile?.birthday ?? null) as LocalDate | null,
  };
}

export async function saveLocalProfile(
  store: LocalStore,
  profile: { fullName?: string; birthday?: LocalDate },
): Promise<void> {
  await store.write(async (changes) => {
    const current = await getLocalProfile(store);
    const next = { ...current, ...profile };
    changes.hasQueued = true;
    changes.meta(
      "profile",
      JSON.stringify({ full_name: next.fullName, birthday: next.birthday, isChanged: true }),
    );
  });
}
