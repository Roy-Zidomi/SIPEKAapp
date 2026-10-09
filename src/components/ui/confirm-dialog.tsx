"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";

export type ConfirmOptions = {
  title: string;
  body: string;
  confirmLabel: string;
  /** "danger" for actions that end or remove something. */
  tone?: "primary" | "danger";
};

/**
 * Asks for confirmation in a modal <dialog> (focus containment and Escape come
 * from the browser). Render the returned element once; `confirm` resolves to
 * true only when the user presses the confirm button.
 */
export function useConfirm(): [(options: ConfirmOptions) => Promise<boolean>, ReactNode] {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const resolveRef = useRef<((value: boolean) => void) | undefined>(undefined);
  const [options, setOptions] = useState<ConfirmOptions>();

  useEffect(() => {
    if (options && !dialogRef.current?.open) dialogRef.current?.showModal();
  }, [options]);

  const confirm = useCallback((next: ConfirmOptions) => new Promise<boolean>((resolve) => {
    resolveRef.current?.(false);
    resolveRef.current = resolve;
    setOptions(next);
  }), []);

  function settle(value: boolean) {
    resolveRef.current?.(value);
    resolveRef.current = undefined;
    if (dialogRef.current?.open) dialogRef.current.close();
  }

  const element = (
    <dialog aria-labelledby={titleId} className="confirm-dialog" onClose={() => settle(false)} ref={dialogRef}>
      <h2 className="text-lg font-semibold" id={titleId}>{options?.title}</h2>
      <p className="mt-2 text-sm leading-6 text-[var(--foreground-muted)]">{options?.body}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button className="button button-secondary" onClick={() => settle(false)} type="button">Batal</button>
        <button className={`button ${options?.tone === "danger" ? "button-danger" : "button-primary"}`} onClick={() => settle(true)} type="button">
          {options?.confirmLabel}
        </button>
      </div>
    </dialog>
  );

  return [confirm, element];
}
