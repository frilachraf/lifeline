import { PageTitle } from "./page-title";

export function CheckEmail({ email, children }: { email?: string; children: string }) {
  return (
    <div role="status">
      <PageTitle title="Check your email" subtitle="One small step left." />
      <p className="mt-6 text-[15px] leading-relaxed">
        {children} <strong className="break-words">{email}</strong>. It can take a minute to arrive,
        and may land in spam.
      </p>
    </div>
  );
}
