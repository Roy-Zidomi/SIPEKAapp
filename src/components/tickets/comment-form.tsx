"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { mutateApi } from "@/lib/http/client";
import type { Role } from "@/modules/tickets/domain";

export function CommentForm({ ticketId, role }: { ticketId: string; role: Role }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setError(undefined);
    // React clears currentTarget once the handler yields, so keep the element for after the await.
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await mutateApi(`/api/v1/tickets/${ticketId}/comments`, { body: form.get("body"), visibility: role === "REPORTER" ? "PUBLIC" : form.get("visibility") });
      formElement.reset(); router.refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Komentar gagal disimpan."); }
    finally { setPending(false); }
  }
  return <form className="mt-5 grid gap-3" onSubmit={submit}>
    <label className="form-label" htmlFor="comment-body">Tambah komentar</label>
    <textarea className="form-control min-h-24" id="comment-body" name="body" required />
    {role !== "REPORTER" ? <select className="form-control" name="visibility"><option value="PUBLIC">Dapat dilihat pelapor</option><option value="INTERNAL">Internal tim</option></select> : null}
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    <button className="button button-secondary justify-self-start" disabled={pending} type="submit">{pending ? "Menyimpan…" : "Kirim komentar"}</button>
  </form>;
}
