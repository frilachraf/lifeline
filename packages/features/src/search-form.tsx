"use client";

import type { ComponentProps } from "react";
import { usePlatform } from "./platform";

/** A form that leads to an address with its values, as links do. */
export function SearchForm({ action, ...props }: ComponentProps<"form"> & { action: string }) {
  const { navigate } = usePlatform();
  return (
    <form
      {...props}
      action={action}
      onSubmit={(event) => {
        event.preventDefault();
        const query = new URLSearchParams();
        for (const [name, value] of new FormData(event.currentTarget)) {
          if (typeof value === "string" && value) query.set(name, value);
        }
        navigate(`${action}?${query}`);
      }}
    />
  );
}
