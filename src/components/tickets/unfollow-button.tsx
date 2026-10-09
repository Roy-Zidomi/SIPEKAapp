"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { mutateApi } from "@/lib/http/client";

export function UnfollowButton({ ticketId }: { ticketId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function unfollow() {
    setPending(true); setError(undefined);
    try {
      await mutateApi(`/api/v1/tickets/${ticketId}/follow`, undefined, "DELETE");
      router.push("/app");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal berhenti mengikuti.");
      setPending(false);
    }
  }

  return <div className="grid gap-2">
    <button className="button button-secondary justify-self-start" disabled={pending} type="button" onClick={() => void unfollow()}>{pending ? "Memproses…" : "Berhenti mengikuti"}</button>
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
  </div>;
}
