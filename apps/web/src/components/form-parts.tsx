"use client";

import { Button } from "@lifeline/ui";
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

export function SubmitButton({
  children,
  pendingLabel,
}: {
  children: ReactNode;
  pendingLabel: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} className="w-full">
      {pending ? pendingLabel : children}
    </Button>
  );
}

export function FormError({ children }: { children?: string }) {
  return (
    <p role="alert" className="text-sm text-alert empty:hidden">
      {children}
    </p>
  );
}
