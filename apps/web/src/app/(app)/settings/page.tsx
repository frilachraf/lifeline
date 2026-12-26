import { Page } from "@lifeline/features";
import { formatLocalDate } from "@lifeline/shared";
import { Button } from "@lifeline/ui";
import type { Metadata } from "next";
import { getProfile } from "@/lib/repository";
import { getTheme, type Theme } from "@/lib/theme";
import { saveTheme, signOut } from "../actions";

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
          <dl className="mt-3 divide-y divide-rule border-y border-rule text-[15px]">
            <Detail label="Name">{profile.fullName || "Not set"}</Detail>
            <Detail label="Your story begins">
              {profile.birthday ? formatLocalDate(profile.birthday) : "Not set"}
            </Detail>
          </dl>
          <form action={signOut} className="mt-6">
            <Button type="submit" variant="outline">
              Sign out
            </Button>
          </form>
        </section>
      </div>
    </Page>
  );
}

function Detail({ label, children }: { label: string; children: string }) {
  return (
    <div className="flex items-baseline gap-4 py-3">
      <dt>{label}</dt>
      <dd className="ml-auto min-w-0 text-right font-hand text-[22px] leading-tight break-words">
        {children}
      </dd>
    </div>
  );
}
