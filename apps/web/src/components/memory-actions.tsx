"use client";

import { type Memory, memoryTitle } from "@lifeline/shared";
import { Button, Icon } from "@lifeline/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { browserRepository } from "@/lib/browser-repository";
import { saveProblem } from "@/lib/errors";
import { ConfirmButton } from "./confirm-dialog";
import { FormError } from "./form-parts";

const LINK =
  "inline-flex h-11 items-center rounded-control border border-rule bg-sheet px-3 text-sm font-bold hover:border-ink-soft";

export function MemoryActions({ memory }: { memory: Memory }) {
  const router = useRouter();
  const [working, setWorking] = useState<"favorite" | "duplicate">();
  const [error, setError] = useState<string>();

  async function run(name: "favorite" | "duplicate", action: () => Promise<void>) {
    setWorking(name);
    setError(undefined);
    try {
      await action();
      router.refresh();
    } catch (problem) {
      setError(saveProblem(problem));
    } finally {
      setWorking(undefined);
    }
  }

  return (
    <div className="mt-8 border-t border-rule pt-5">
      <div className="flex flex-wrap gap-2">
        <Link href={`/memories/${memory.id}/edit`} className={LINK}>
          Edit
        </Link>
        <Button
          variant="outline"
          aria-pressed={memory.isFavorite}
          disabled={Boolean(working)}
          className="aria-pressed:bg-wash"
          onClick={() =>
            run("favorite", () =>
              browserRepository().patch(memory.id, { isFavorite: !memory.isFavorite }),
            )
          }
        >
          <Icon name="heart" size={17} />
          Favourite
        </Button>
        <Button
          variant="outline"
          disabled={Boolean(working)}
          onClick={() =>
            run("duplicate", async () => {
              const copyId = crypto.randomUUID();
              await browserRepository().duplicate(memory, copyId);
              router.push(`/memories/${copyId}/edit`);
            })
          }
        >
          {working === "duplicate" ? "Copying…" : "Duplicate"}
        </Button>
        <ConfirmButton
          label="Delete"
          title={`Delete “${memoryTitle(memory)}”?`}
          confirmLabel="Delete memory"
          onConfirm={async () => {
            await browserRepository().remove(memory.id);
            router.push(`/memories?deleted=${memory.id}`);
            router.refresh();
          }}
        >
          It will disappear from your archive. You can undo this on the next page.
        </ConfirmButton>
      </div>
      <FormError>{error}</FormError>
    </div>
  );
}

export function UndoDelete({ id }: { id: string }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  return (
    <div
      role="status"
      className="mb-6 flex max-w-2xl flex-wrap items-center gap-x-4 gap-y-2 rounded-control border border-rule bg-sheet px-4 py-2 text-[15px]"
    >
      Memory deleted.
      <Button
        variant="outline"
        className="ml-auto"
        onClick={async () => {
          try {
            await browserRepository().restore(id);
            router.push(`/memories/${id}`);
            router.refresh();
          } catch (problem) {
            setError(saveProblem(problem));
          }
        }}
      >
        Undo
      </Button>
      <FormError>{error}</FormError>
    </div>
  );
}
