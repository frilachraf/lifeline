import { BackupSection, ConfirmButton, FormError, Page, ProfileForm } from "@lifeline/features";
import { formatDateTime, type LocalDate } from "@lifeline/shared";
import { type Archive, describeSync, saveLocalProfile, serverSchema } from "@lifeline/sync-engine";
import { Button, TextField } from "@lifeline/ui";
import { type FormEvent, useState } from "react";
import { z } from "zod";
import { useArchiveStatus } from "./app";
import { applyTheme, THEMES, useTheme } from "./theme";

interface Profile {
  fullName: string;
  birthday: LocalDate | null;
}

export function SettingsScreen({ archive, profile }: { archive: Archive; profile: Profile }) {
  const theme = useTheme();
  return (
    <Page title="Settings" subtitle="Make this notebook yours.">
      <div className="max-w-xl space-y-10">
        <section aria-labelledby="appearance">
          <h2 id="appearance" className="font-display text-2xl">
            Appearance
          </h2>
          <div className="mt-4 inline-flex rounded-action border border-rule bg-sheet p-[3px]">
            {THEMES.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={value === theme}
                onClick={() => applyTheme(value)}
                className="h-11 cursor-pointer rounded-control px-4 text-[13px] font-bold hover:bg-paper aria-pressed:bg-wash"
              >
                {label}
              </button>
            ))}
          </div>
        </section>
        <section aria-labelledby="you">
          <h2 id="you" className="font-display text-2xl">
            You
          </h2>
          <div className="mt-4">
            <ProfileForm
              // Filled in again when a sync brings another name or birthday.
              key={`${profile.fullName}|${profile.birthday}`}
              {...profile}
              submitLabel="Save"
              onSave={(changes) => saveLocalProfile(archive.store, changes)}
            />
          </div>
        </section>
        <SyncSection archive={archive} />
        <BackupSection profile={profile} />
      </div>
    </Page>
  );
}

function SyncSection({ archive }: { archive: Archive }) {
  const status = useArchiveStatus(archive);
  const { email, state, pending, lastSyncedAt } = status;
  return (
    <section aria-labelledby="sync">
      <h2 id="sync" className="font-display text-2xl">
        Sync
      </h2>
      <p role="status" className="mt-3 font-hand text-[22px] leading-tight">
        {describeSync(status, "computer")}
      </p>
      {lastSyncedAt && (
        <p className="mt-1 text-sm text-ink-soft">Last synced {formatDateTime(lastSyncedAt)}.</p>
      )}
      {state === "other-account" && (
        <div className="mt-4 max-w-[60ch] text-[15px] leading-relaxed">
          <p>
            This computer holds the archive of another account, so nothing is synced. Sign out and
            use that account, or remove the archive from this computer.
          </p>
          <EraseButton archive={archive} pending={pending} />
        </div>
      )}
      {email && state !== "signed-out" ? (
        <>
          <p className="mt-3 text-[15px] break-words">Signed in as {email}.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={state === "syncing"}
              onClick={() => void archive.syncNow()}
            >
              Sync now
            </Button>
            <Button variant="outline" onClick={() => void archive.signOut()}>
              Sign out
            </Button>
          </div>
        </>
      ) : (
        <SignInForm archive={archive} />
      )}
    </section>
  );
}

function EraseButton({ archive, pending }: { archive: Archive; pending: number }) {
  return (
    <div className="mt-3">
      <ConfirmButton
        label="Remove from this computer"
        title="Remove this archive from the computer?"
        confirmLabel="Remove archive"
        onConfirm={() => archive.erase()}
      >
        {pending > 0
          ? `${pending} changes were never synced and will be lost for good. Save a backup first to keep them.`
          : "What was synced stays in the other account."}
      </ConfirmButton>
    </div>
  );
}

const signInSchema = z.object({
  url: serverSchema.shape.url,
  key: serverSchema.shape.key,
  email: z.string().trim().min(1, { error: "Enter your email." }),
  password: z.string().min(1, { error: "Enter your password." }),
});

function SignInForm({ archive }: { archive: Archive }) {
  const { server, email } = useArchiveStatus(archive);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [error, setError] = useState<string>();
  const [isWorking, setIsWorking] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = signInSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    setErrors(input.success ? {} : z.flattenError(input.error).fieldErrors);
    setError(undefined);
    if (!input.success) return;
    const { email, password, ...server } = input.data;
    setIsWorking(true);
    try {
      await archive.signIn(server, email, password);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
      setIsWorking(false);
    }
  }

  const serverError = errors.url ?? errors.key;
  return (
    <form onSubmit={signIn} noValidate className="mt-4 max-w-[396px] space-y-5">
      <p className="text-[15px] leading-relaxed">
        Sign in to see the same archive on your phone and on the web. Everything keeps working
        without an account, on this computer only.
      </p>
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        defaultValue={email ?? undefined}
        error={errors.email?.[0]}
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        error={errors.password?.[0]}
      />
      <details open={!server || Boolean(serverError)} className="border-y border-rule">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold">
          Server
        </summary>
        <div className="space-y-5 pt-2 pb-5">
          <TextField
            label="Address"
            name="url"
            type="url"
            placeholder="https://your-project.supabase.co"
            defaultValue={server?.url}
            error={errors.url?.[0]}
          />
          <TextField
            label="Publishable key"
            name="key"
            defaultValue={server?.key}
            hint="From your Supabase project, under API keys."
            error={errors.key?.[0]}
          />
        </div>
      </details>
      <FormError>{error}</FormError>
      <Button type="submit" disabled={isWorking}>
        {isWorking ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
