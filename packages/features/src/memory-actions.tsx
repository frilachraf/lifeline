"use client";

import { type Memory, memoryTitle } from "@lifeline/shared";
import { Button, Icon } from "@lifeline/ui";
import { useState } from "react";
import { ConfirmButton } from "./confirm-dialog";
import { saveProblem } from "./errors";
import { FormError } from "./form-error";
import { usePlatform } from "./platform";
import { useRefresh } from "./queries";

/** Edit, favourite, duplicate and delete. The screen decides what is shown afterwards. */
export function MemoryActions({
  memory,
  onEdit,
  onDuplicated,
  onDeleted,
}: {
  memory: Memory;
  onEdit: () => void;
  onDuplicated: (id: string) => void;
  onDeleted: () => void;
}) {
  const { repository } = usePlatform();
  const refresh = useRefresh();
  const [working, setWorking] = useState<"favorite" | "duplicate">();
  const [error, setError] = useState<string>();

  async function run(name: "favorite" | "duplicate", action: () => Promise<void>) {
    setWorking(name);
    setError(undefined);
    try {
      await action();
    } catch (problem) {
      setError(saveProblem(problem));
    } finally {
      setWorking(undefined);
    }
  }

  return (
    <div className="mt-8 border-t border-rule pt-5">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={onEdit}>
          Edit
        </Button>
        <Button
          variant="outline"
          aria-pressed={memory.isFavorite}
          disabled={Boolean(working)}
          className="aria-pressed:bg-wash"
          onClick={() =>
            run("favorite", async () => {
              await repository.patch(memory.id, { isFavorite: !memory.isFavorite });
              await refresh();
            })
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
              await repository.duplicate(memory, copyId);
              await refresh();
              onDuplicated(copyId);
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
            await repository.remove(memory.id);
            onDeleted();
            await refresh();
          }}
        >
          It will disappear from your archive. You can undo this right afterwards.
        </ConfirmButton>
      </div>
      <FormError>{error}</FormError>
    </div>
  );
}

/** The actions on a memory's own page. */
export function MemoryPageActions({ memory }: { memory: Memory }) {
  const { navigate } = usePlatform();
  return (
    <MemoryActions
      memory={memory}
      onEdit={() => navigate(`/memories/${memory.id}/edit`)}
      onDuplicated={(id) => navigate(`/memories/${id}/edit`)}
      onDeleted={() => navigate(`/memories?deleted=${memory.id}`)}
    />
  );
}

export function UndoDelete({ id }: { id: string }) {
  const { repository, navigate } = usePlatform();
  const refresh = useRefresh();
  return (
    <Notice
      action="Undo"
      onAction={async () => {
        await repository.restore(id);
        navigate(`/memories/${id}`);
        await refresh();
      }}
    >
      Memory deleted.
    </Notice>
  );
}

/** One line about what just happened, with a way back. */
export function Notice({
  children,
  action,
  onAction,
  onClose,
  className = "mb-6 max-w-2xl",
}: {
  children: string;
  action?: string;
  onAction?: () => Promise<void> | void;
  onClose?: () => void;
  className?: string;
}) {
  const [error, setError] = useState<string>();
  return (
    <div
      role="status"
      className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-control border border-rule bg-sheet px-4 py-2 text-[15px] ${className}`}
    >
      {children}
      {action && (
        <Button
          variant="outline"
          className="ml-auto"
          onClick={async () => {
            try {
              await onAction?.();
            } catch (problem) {
              setError(saveProblem(problem));
            }
          }}
        >
          {action}
        </Button>
      )}
      {onClose && (
        <button
          type="button"
          aria-label="Dismiss"
          onClick={onClose}
          className="grid size-9 cursor-pointer place-items-center"
        >
          <Icon name="close" size={13} />
        </button>
      )}
      <FormError>{error}</FormError>
    </div>
  );
}
