import { collectionsKey, memoriesKey, Page, TimelineScreen } from "@lifeline/features";
import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { getProfile, getRepository } from "@/lib/repository";
import { BirthdayForm } from "./birthday-form";

export default async function TimelinePage() {
  const profile = await getProfile();
  if (!profile.birthday) {
    return (
      <Page
        title={profile.fullName ? `Hello, ${profile.fullName}` : "Hello"}
        subtitle="A little archive of life, one moment at a time."
      >
        <BirthdayForm />
      </Page>
    );
  }

  // The first page already has the memories. From there the browser keeps them up to date.
  const repository = await getRepository();
  const client = new QueryClient();
  await Promise.all([
    client.fetchQuery({ queryKey: memoriesKey, queryFn: () => repository.list() }),
    client.fetchQuery({ queryKey: collectionsKey, queryFn: () => repository.listCollections() }),
  ]);
  return (
    <HydrationBoundary state={dehydrate(client)}>
      <TimelineScreen birthday={profile.birthday} />
    </HydrationBoundary>
  );
}
