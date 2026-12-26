"use client";

import type { ComponentProps } from "react";
import { MemoryForm } from "./memory-form";
import { usePlatform } from "./platform";
import { useRefresh } from "./queries";

/** The form as a page of its own. Opens the memory once it is saved. */
export function MemoryEditor(props: Omit<ComponentProps<typeof MemoryForm>, "onSaved">) {
  const { navigate } = usePlatform();
  const refresh = useRefresh();
  return (
    <MemoryForm
      {...props}
      onSaved={({ id }) => {
        navigate(`/memories/${id}`, { replace: true });
        void refresh();
      }}
    />
  );
}
