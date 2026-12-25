import type { Metadata } from "next";
import { PageTitle } from "@/components/page-title";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Choose a new password" };

// Only reachable with a session, which the link in the email provides.
export default function ResetPasswordPage() {
  return (
    <>
      <PageTitle title="A new password" subtitle="Then straight back to your pages." />
      <ResetPasswordForm />
    </>
  );
}
