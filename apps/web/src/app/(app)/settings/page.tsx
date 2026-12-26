import { BackupSection, Page, ProfileForm } from "@lifeline/features";
import { Button } from "@lifeline/ui";
import type { Metadata } from "next";
import { getProfile } from "@/lib/repository";
import { getTheme, type Theme } from "@/lib/theme";
import { saveProfile, saveTheme, signOut } from "../actions";

export const metadata: Metadata = { title: "Settings" };

const THEMES: { value: Theme; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Match device" },
];

export default async function SettingsPage() {
  const [profile, theme] = await Promise.all([getProfile(), getTheme()]);
  return (
    <Page title="Settings" subtitle="Make this notebook yours.">
      <div className="max-w-xl space-y-10">
        <section aria-labelledby="appearance">
          <h2 id="appearance" className="font-display text-2xl">
            Appearance
          </h2>
          <p className="mt-1 text-sm text-ink-soft">Used in this browser only.</p>
          <form
            action={saveTheme}
            className="mt-4 inline-flex rounded-action border border-rule bg-sheet p-[3px]"
          >
            {THEMES.map(({ value, label }) => (
              <button
                key={value}
                type="submit"
                name="theme"
                value={value}
                aria-pressed={value === theme}
                className="h-11 cursor-pointer rounded-control px-4 text-[13px] font-bold hover:bg-paper aria-pressed:bg-wash"
              >
                {label}
              </button>
            ))}
          </form>
        </section>
        <section aria-labelledby="account">
          <h2 id="account" className="font-display text-2xl">
            You
          </h2>
          <div className="mt-4">
            <ProfileForm
              fullName={profile.fullName}
              birthday={profile.birthday}
              submitLabel="Save"
              onSave={saveProfile}
            />
          </div>
        </section>
        <BackupSection profile={{ fullName: profile.fullName, birthday: profile.birthday }} />
        <section aria-labelledby="session">
          <h2 id="session" className="font-display text-2xl">
            Account
          </h2>
          <form action={signOut} className="mt-4">
            <Button type="submit" variant="outline">
              Sign out
            </Button>
          </form>
        </section>
      </div>
    </Page>
  );
}
