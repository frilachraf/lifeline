"use client";

import { type Collection, collectionNameSchema } from "@lifeline/shared";
import { Button, Icon, TextField } from "@lifeline/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { browserRepository } from "@/lib/browser-repository";
import { ConfirmButton } from "./confirm-dialog";

export function CollectionManager({
  collections,
}: {
  collections: (Collection & { memoryCount: number })[];
}) {
  const router = useRouter();
  const [renaming, setRenaming] = useState<string>();
  return (
    <div className="max-w-2xl">
      {collections.length > 0 && (
        <ul className="mb-8 border-t border-rule">
          {collections.map(({ id, name, memoryCount }) => (
            <li key={id} className="border-b border-rule py-2">
              {renaming === id ? (
                <NameForm
                  id={id}
                  name={name}
                  label="New name"
                  submitLabel="Rename"
                  onDone={() => setRenaming(undefined)}
                />
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={{ pathname: "/memories", query: { collection: id } }}
                    className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-[15px] hover:underline"
                  >
                    <Icon name="folder" />
                    <span className="min-w-0 font-bold break-words">{name}</span>
                    <span className="ml-auto shrink-0 font-hand text-[21px]">
                      {memoryCount} {memoryCount === 1 ? "memory" : "memories"}
                    </span>
                  </Link>
                  <Button variant="outline" onClick={() => setRenaming(id)}>
                    Rename
                  </Button>
                  <ConfirmButton
                    label="Delete"
                    title={`Delete “${name}”?`}
                    confirmLabel="Delete collection"
                    onConfirm={async () => {
                      await browserRepository().removeCollection(id);
                      router.refresh();
                    }}
                  >
                    Its memories stay in your archive. They just won’t be in a collection.
                  </ConfirmButton>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <NameForm label="New collection" submitLabel="Create" />
    </div>
  );
}

function NameForm({
  id,
  name = "",
  label,
  submitLabel,
  onDone,
}: {
  id?: string;
  name?: string;
  label: string;
  submitLabel: string;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);
  return (
    <form
      noValidate
      className="flex items-start gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        const parsed = collectionNameSchema.safeParse(value);
        if (!parsed.success) return setError(parsed.error.issues[0]?.message);
        setIsSaving(true);
        setError(undefined);
        try {
          await browserRepository().saveCollection({
            id: id ?? crypto.randomUUID(),
            name: parsed.data,
          });
          setValue("");
          onDone?.();
          router.refresh();
        } catch (problem) {
          setError((problem as Error).message);
        } finally {
          setIsSaving(false);
        }
      }}
    >
      <TextField
        label={label}
        value={value}
        onChange={({ target }) => setValue(target.value)}
        error={error}
        className="flex-1"
      />
      <Button type="submit" disabled={isSaving} className="mt-[27px]">
        {submitLabel}
      </Button>
      {onDone && (
        <Button variant="outline" onClick={onDone} className="mt-[27px] h-[49px]!">
          Cancel
        </Button>
      )}
    </form>
  );
}
