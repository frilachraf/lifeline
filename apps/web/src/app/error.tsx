"use client";

import { Button } from "@lifeline/ui";
import { PageTitle } from "@/components/page-title";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-[440px] px-[22px] py-16">
      <PageTitle title="This page didn’t open" subtitle="Your memories are safe." />
      <p className="mt-6 mb-6 text-[15px]">
        We couldn’t load your archive. Check your connection, then try again.
      </p>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
