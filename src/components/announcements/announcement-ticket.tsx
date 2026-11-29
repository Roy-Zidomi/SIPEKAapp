"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { mutateApi } from "@/lib/http/client";
import { labelOf, ticketStatusLabels } from "@/lib/labels";
import type { AnnouncementTicket } from "@/modules/announcements/model";
import type { Role } from "@/modules/tickets/domain";

/**
 * The report an announcement links. A reporter hit by the same problem follows
 * it for its progress instead of filing another report; coordinators and the
 * reporter who filed it open it.
 */
export function AnnouncementTicketLink({ ticket, viewerRole }: { ticket: AnnouncementTicket; viewerRole: Role }) {
  const router = useRouter();
  const [following, setFollowing] = useState(ticket.is_following);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const opens = viewerRole === "COORDINATOR" || ticket.is_mine;

  async function follow() {
    setPending(true); setError(undefined);
    try {
      await mutateApi(`/api/v1/tickets/${ticket.id}/follow`, {});
      setFollowing(true);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Laporan gagal diikuti.");
    } finally { setPending(false); }
  }

  return <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
    <span>
      Laporan terkait:{" "}
      {opens
        ? <Link className="font-mono font-semibold underline" href={`/app/tickets/${ticket.id}`}>{ticket.ticket_number}</Link>
        : <span className="font-mono font-semibold">{ticket.ticket_number}</span>}
      {" · "}{labelOf(ticketStatusLabels, ticket.status)}
      {ticket.is_mine ? " · laporan Anda" : ""}
    </span>
    {viewerRole === "REPORTER" && !ticket.is_mine
      ? following
        ? <span className="font-semibold">Anda mengikuti laporan ini</span>
        : ticket.can_follow
          ? <button className="button button-secondary button-compact" disabled={pending} type="button" onClick={follow}>{pending ? "Memproses…" : "Ikuti perkembangan"}</button>
          : null
      : null}
    {error ? <span className="text-[var(--danger)]" role="alert">{error}</span> : null}
  </span>;
}
