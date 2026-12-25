"use client";

import { Button } from "@lifeline/ui";
import { type ReactNode, useId, useRef, useState } from "react";
import { saveProblem } from "@/lib/errors";

/** A button that asks before it acts. */
export function ConfirmButton({
  label,
  title,
  children,
  confirmLabel,
  onConfirm,
}: {
  label: string;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [isWorking, setIsWorking] = useState(false);
  const [error, setError] = useState<string>();

  async function confirm() {
    setIsWorking(true);
    setError(undefined);
    try {
      await onConfirm();
      dialog.current?.close();
    } catch (problem) {
      setError(saveProblem(problem));
    } finally {
      setIsWorking(false);
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => dialog.current?.showModal()}>
        {label}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto w-[min(420px,calc(100vw-44px))] rounded-action border border-rule bg-sheet p-6 text-ink shadow-paper backdrop:bg-black/40"
      >
        <h2 id={titleId} className="font-display text-2xl leading-tight break-words">
          {title}
        </h2>
        <p className="mt-2 text-[15px] leading-relaxed">{children}</p>
        <p role="alert" className="mt-3 text-sm text-alert empty:hidden">
          {error}
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => dialog.current?.close()}>
            Cancel
          </Button>
          <Button className="h-11!" disabled={isWorking} onClick={confirm}>
            {confirmLabel}
          </Button>
        </div>
      </dialog>
    </>
  );
}
