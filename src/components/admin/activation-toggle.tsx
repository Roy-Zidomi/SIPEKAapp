"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { useConfirm } from "@/components/ui/confirm-dialog";
import { mutateApi } from "@/lib/http/client";

/** Activates or deactivates one catalog item; deactivation asks first and explains the effect. */
export function ActivationToggle({ endpoint, name, isActive, deactivateEffect }: {
  endpoint: string;
  name: string;
  isActive: boolean;
  deactivateEffect: string;
}) {
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function toggle() {
    if (isActive && !(await confirm({ title: `Nonaktifkan ${name}?`, body: deactivateEffect, confirmLabel: "Nonaktifkan", tone: "danger" }))) return;
    setPending(true);
    setError(undefined);
    try {
      await mutateApi(endpoint, {
        is_active: !isActive,
        reason: isActive ? "Dinonaktifkan melalui panel admin" : "Diaktifkan melalui panel admin",
      }, "PATCH");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Status gagal diubah.");
    } finally {
      setPending(false);
    }
  }

  return <div className="grid justify-items-start gap-2 sm:justify-items-end">
    <button className="button button-secondary button-compact" disabled={pending} type="button" onClick={() => void toggle()}>
      {isActive ? "Nonaktifkan" : "Aktifkan"}
    </button>
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    {confirmDialog}
  </div>;
}
