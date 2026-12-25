import { toProfile } from "@lifeline/database";
import { formatLocalDate } from "@lifeline/shared";
import { Button, Icon, Wordmark } from "@lifeline/ui";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/page-title";
import { createClient, getUserId } from "@/lib/supabase/server";
import { signOut } from "./actions";
import { BirthdayForm } from "./birthday-form";

export default async function HomePage() {
  const userId = await getUserId();
  if (!userId) redirect("/login");

  const supabase = await createClient();
  const [profileResult, memories] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).single(),
    supabase.from("memories").select("id", { count: "exact", head: true }).is("deleted_at", null),
  ]);
  if (profileResult.error) throw profileResult.error;
  if (memories.error) throw memories.error;

  const profile = toProfile(profileResult.data);
  const count = memories.count ?? 0;

  return (
    <div className="mx-auto max-w-2xl px-[22px] py-6 lg:py-12">
      <header className="mb-10 flex items-center justify-between">
        <Wordmark />
        <form action={signOut}>
          <Button type="submit" variant="outline">
            Sign out
          </Button>
        </form>
      </header>
      <main>
        <PageTitle
          title={profile.fullName ? `Hello, ${profile.fullName}` : "Hello"}
          subtitle="A little archive of life, one moment at a time."
        />
        {profile.birthday ? (
          <dl className="mt-7 divide-y divide-rule border-b border-rule text-[15px]">
            <div className="flex items-center gap-3 py-4">
              <Icon name="calendar" />
              <dt>Your story begins</dt>
              <dd className="ml-auto font-hand text-[22px]">{formatLocalDate(profile.birthday)}</dd>
            </div>
            <div className="flex items-center gap-3 py-4">
              <Icon name="notebook" />
              <dt>Memories kept</dt>
              <dd className="ml-auto font-hand text-[22px]">{count}</dd>
            </div>
          </dl>
        ) : (
          <BirthdayForm />
        )}
      </main>
    </div>
  );
}
