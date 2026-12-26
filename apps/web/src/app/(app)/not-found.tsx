import { Page } from "@lifeline/features";
import Link from "next/link";

export default function NotFound() {
  return (
    <Page title="This page is missing" subtitle="It may have been removed.">
      <Link href="/" className="font-bold underline underline-offset-4">
        Back to my timeline
      </Link>
    </Page>
  );
}
