"use client";

import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";
import { MemoryForm } from "./memory-form";

/** The form as a page of its own. Opens the memory once it is saved. */
export function MemoryEditor(props: Omit<ComponentProps<typeof MemoryForm>, "onSaved">) {
  const router = useRouter();
  return (
    <MemoryForm
      {...props}
      onSaved={({ id }) => {
        router.replace(`/memories/${id}`);
        router.refresh();
      }}
    />
  );
}
