import { Info } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AttachmentGallery, ResolutionPhotos } from "@/components/tickets/attachment-gallery";
import { CommentForm } from "@/components/tickets/comment-form";
import { StatusBadge } from "@/components/tickets/status-badge";
import { TicketActions } from "@/components/tickets/ticket-actions";
import { TicketFeedback } from "@/components/tickets/ticket-feedback";
import { TicketProgress } from "@/components/tickets/ticket-progress";
import { TicketTabs, type TicketTab } from "@/components/tickets/ticket-tabs";
import { UnfollowButton } from "@/components/tickets/unfollow-button";
import { VendorContact, type VendorContactInfo } from "@/components/tickets/vendor-contact";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { orNotFound } from "@/lib/http/page";
import { labelOf, priorityLabels, resolutionStatusLabels, workLogTypeLabels } from "@/lib/labels";
import { ticketFeedback, withinFeedbackWindow } from "@/modules/tickets/feedback";
import { followedTicketSummary, type FollowedTicket } from "@/modules/tickets/followers";
import { duplicateCandidates, duplicateCount, duplicateTarget, ticketDetail } from "@/modules/tickets/queries";
import { DuplicateNotice } from "@/components/tickets/duplicate-notice";
import { verificationRule } from "@/modules/tickets/verification-rule";
import { activeAssignment as loadActiveAssignment, canRecordWork } from "@/modules/tickets/work-handler";
import { formatDateTime } from "@/lib/format/datetime";

export const metadata: Metadata = { title: "Detail laporan" };

function assignmentLabel(value: unknown) {
  if (!value || typeof value !== "object") return "Pelaksana tidak diketahui";
  const snapshot = value as { type?: string; technician_name?: string | null; vendor_name?: string | null };
  if (snapshot.type === "EXTERNAL") {
    return snapshot.technician_name
      ? `${snapshot.vendor_name ?? "Vendor"} — ${snapshot.technician_name}`
      : snapshot.vendor_name ?? "Vendor eksternal";
  }
  return snapshot.technician_name ?? "Teknisi internal";
}

function FollowedTicketView({ ticket }: { ticket: FollowedTicket }) {
  return <div>
    <Link className="text-sm font-semibold text-[var(--accent-strong)]" href="/app">← Kembali ke ringkasan</Link>
    <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
      <div><p className="font-mono text-sm font-semibold text-[var(--accent-strong)]">{ticket.ticket_number}</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{ticket.title}</h1><p className="mt-2 text-sm text-[var(--foreground-muted)]">{[ticket.building_name, ticket.room_name].filter(Boolean).join(" · ")}{ticket.building_name || ticket.room_name ? " · " : ""}{ticket.affected} orang terdampak</p></div>
      <StatusBadge status={ticket.status} />
    </div>
    <p className="alert alert-info mt-6">Anda mengikuti laporan ini karena mengalami masalah yang sama, dan akan menerima kabar perkembangannya. Uraian, foto, dan percakapan hanya terlihat oleh pelapornya dan tim yang menangani.</p>
    <div className="mt-6 grid gap-6">
      <TicketProgress
        assignedAt={ticket.first_assigned_at}
        closedAt={ticket.closed_at}
        priority={ticket.priority}
        resolvedAt={ticket.latest_resolution_at}
        startedAt={ticket.first_started_at}
        status={ticket.status}
        submittedAt={ticket.submitted_at}
        targetAt={ticket.target_at}
        terminatedAt={ticket.terminated_at}
        triagedAt={ticket.first_triaged_at}
      />
      <UnfollowButton ticketId={ticket.id} />
    </div>
  </div>;
}

export default async function TicketDetailPage({ params, searchParams }: { params: Promise<{ ticketId: string }>; searchParams: Promise<{ created?: string }> }) {
  const actor = await requirePageActor(["REPORTER", "COORDINATOR", "TECHNICIAN"]);
  const { ticketId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(ticketId)) notFound();
  const loaded = await orNotFound(withActorTransaction(actor, async (tx) => {
    try {
      const detail = await ticketDetail(tx, ticketId);
      // Coordinators contact vendors directly: they have no account and get no notification.
      const handler = detail.assignments.find((item) => item.status === "ACTIVE") ?? detail.assignments[0];
      const vendor = actor.role === "COORDINATOR" && handler?.handler_type === "EXTERNAL" && handler.vendor_id
        ? (await tx<VendorContactInfo[]>`select name, contact_name, phone, email from app.vendors where id = ${String(handler.vendor_id)}`)[0] ?? null
        : null;
      return {
        vendor,
        separateVerifier: actor.role === "COORDINATOR" && (await verificationRule(tx)).separate_result_verifier,
        detail,
        feedback: actor.role === "TECHNICIAN" ? null : await ticketFeedback(tx, ticketId),
        followers: actor.role === "COORDINATOR"
          ? Number((await tx<Array<{ count: number }>>`select count(*)::int as count from app.ticket_followers where ticket_id = ${ticketId}`)[0]?.count ?? 0)
          : 0,
        recordsWork: actor.role !== "REPORTER" && canRecordWork(actor, await loadActiveAssignment(tx, ticketId)),
        duplicateOf: detail.ticket.duplicate_of_ticket_id ? await duplicateTarget(tx, ticketId) : null,
        duplicateOptions: actor.role === "COORDINATOR" && detail.ticket.status === "SUBMITTED" ? await duplicateCandidates(tx, ticketId) : [],
        duplicates: actor.role === "COORDINATOR" ? await duplicateCount(tx, ticketId) : 0,
      };
    } catch (error) {
      // Someone who follows this report may not read it, but may see its progress.
      if (error instanceof ApiError && error.status === 404 && actor.role === "REPORTER") {
        const followed = await followedTicketSummary(tx, ticketId);
        if (followed) return { followed };
      }
      throw error;
    }
  }));
  if ("followed" in loaded && loaded.followed) return <FollowedTicketView ticket={loaded.followed} />;
  const { detail, feedback, followers, recordsWork, duplicateOf, duplicateOptions, duplicates, vendor, separateVerifier } = loaded;
  const ticket = detail.ticket;
  const activeAssignment = detail.assignments.find((item) => item.status === "ACTIVE");
  const pendingResolution = detail.resolutions.find((item) => item.status === "PENDING");
  const verifiesOwnResult = Boolean(separateVerifier && pendingResolution && String(pendingResolution.recorded_by) === actor.id);
  const query = await searchParams;
  const isFacility = ticket.service_domain_code === "FACILITY";
  const firstAssignedAt = detail.assignments.map((item) => item.assigned_at as Date).sort((a, b) => a.getTime() - b.getTime())[0];
  const latestResolution = detail.resolutions[0];
  const isOwnReport = actor.role === "REPORTER" && ticket.origin_type === "USER";
  const isTerminal = ["CLOSED", "REJECTED", "CANCELLED"].includes(String(ticket.status));
  const closedAt = ticket.closed_at as Date | null;
  const canRate = isOwnReport && ticket.status === "CLOSED" && !feedback && withinFeedbackWindow(closedAt);
  const followUpHref = isOwnReport && isTerminal ? `${isFacility ? "/app/tickets/new" : "/app/helpdesk/new"}?related=${ticketId}` : undefined;
  const tabs: TicketTab[] = [
    {
      id: "riwayat",
      label: "Riwayat status",
      content: <ol className="timeline">{detail.history.map((event) => <li key={String(event.id)}><div><p className="font-semibold"><StatusBadge status={String(event.to_status)} /></p><p className="mt-2 text-sm text-[var(--foreground-muted)]">{formatDateTime(event.changed_at, "—")} · {String(event.changed_by_name ?? "Sistem")}</p>{event.reason ? <p className="mt-2 text-sm">{String(event.reason)}</p> : null}</div></li>)}</ol>,
    },
    ...(detail.work_logs.length ? [{
      id: "pekerjaan",
      label: "Catatan pekerjaan",
      count: detail.work_logs.length,
      content: <ul className="divide-y divide-[var(--border)]">{detail.work_logs.map((log) => <li className="py-4 first:pt-0 last:pb-0" key={String(log.id)}><div className="flex justify-between gap-3"><strong>{labelOf(workLogTypeLabels, log.event_type)}</strong><span className="text-xs text-[var(--foreground-muted)]">{formatDateTime(log.recorded_at, "—")}</span></div><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{String(log.description)}</p>{log.visibility === "INTERNAL" ? <span className="badge badge-warning mt-2">Internal</span> : null}</li>)}</ul>,
    }] : []),
    ...(detail.resolutions.length ? [{
      id: "hasil",
      label: "Hasil & verifikasi",
      count: detail.resolutions.length,
      content: <ul className="grid gap-4">{detail.resolutions.map((resolution) => <li className="rounded-[var(--radius-control)] border border-[var(--border)] p-4" key={String(resolution.id)}><div className="flex justify-between gap-3"><strong>{labelOf(resolutionStatusLabels, resolution.status)}</strong><span className="text-xs text-[var(--foreground-muted)]">{formatDateTime(resolution.recorded_at, "—")}</span></div>{resolution.finding ? <p className="mt-3 text-sm"><strong>Temuan:</strong> {String(resolution.finding)}</p> : null}<p className={`${resolution.finding ? "mt-2" : "mt-3"} text-sm`}><strong>Tindakan:</strong> {String(resolution.action_summary)}</p><p className="mt-2 text-sm"><strong>Hasil uji:</strong> {String(resolution.test_result)}</p><ResolutionPhotos attachments={detail.attachments} resolutionId={String(resolution.id)} />{resolution.no_photo_reason ? <p className="mt-2 text-sm"><strong>Tanpa foto:</strong> {String(resolution.no_photo_reason)}</p> : null}{resolution.verification_notes ? <p className="mt-3 border-t border-[var(--border)] pt-3 text-sm"><strong>Verifikasi:</strong> {String(resolution.verification_notes)}</p> : null}</li>)}</ul>,
    }] : []),
    {
      id: "percakapan",
      label: "Percakapan",
      count: detail.comments.length,
      content: <>{detail.comments.length ? <ul className="grid gap-3">{detail.comments.map((comment) => <li className="rounded-[var(--radius-control)] bg-[var(--surface-muted)] p-4" key={String(comment.id)}><div className="flex justify-between gap-3 text-xs text-[var(--foreground-muted)]"><span>{String(comment.author_name ?? "Pengguna")}</span><span>{formatDateTime(comment.created_at, "—")}</span></div><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{String(comment.body)}</p>{comment.visibility === "INTERNAL" ? <span className="badge badge-warning mt-2">Internal</span> : null}</li>)}</ul> : <p className="text-sm text-[var(--foreground-muted)]">Belum ada komentar.</p>}{isTerminal ? <p className="mt-4 text-sm text-[var(--foreground-muted)]">Laporan sudah berakhir sehingga tidak menerima komentar baru.</p> : <CommentForm ticketId={ticketId} role={actor.role} />}</>,
    },
    ...(detail.attachments.length ? [{
      id: "foto",
      label: "Foto",
      count: detail.attachments.length,
      content: <AttachmentGallery attachments={detail.attachments} />,
    }] : []),
  ];
  // Open the part that needs attention now: the result to verify, or the question to answer.
  const initialTab = ticket.status === "RESOLVED" && detail.resolutions.length ? "hasil"
    : ticket.status === "NEED_INFORMATION" ? "percakapan"
      : "riwayat";
  return <div>
    <Link className="text-sm font-semibold text-[var(--accent-strong)]" href={isFacility ? "/app/tickets" : "/app/helpdesk"}>← Kembali ke daftar</Link>
    {query.created ? <p className="alert alert-info mt-5" role="status">Permintaan berhasil dibuat dan masuk antrean.</p> : null}
    <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
      <div><p className="font-mono text-sm font-semibold text-[var(--accent-strong)]">{String(ticket.ticket_number)}</p><h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{String(ticket.title)}</h1><p className="mt-2 text-sm text-[var(--foreground-muted)]">Dikirim {formatDateTime(ticket.submitted_at, "—")}</p></div>
      <StatusBadge status={String(ticket.status)} />
    </div>
    <div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="grid gap-6">
        <TicketProgress
          assignedAt={firstAssignedAt}
          closedAt={ticket.closed_at as Date | null}
          priority={ticket.priority ? String(ticket.priority) : null}
          resolvedAt={latestResolution ? latestResolution.recorded_at as Date : null}
          startedAt={ticket.first_started_at as Date | null}
          status={String(ticket.status)}
          submittedAt={ticket.submitted_at as Date}
          targetAt={ticket.target_at as Date | null}
          targetBasis={ticket.target_basis ? String(ticket.target_basis) : null}
          terminatedAt={ticket.terminated_at as Date | null}
          triagedAt={ticket.first_triaged_at as Date | null}
        />
        <section className="panel p-5 sm:p-6"><h2 className="card-title text-lg"><Info aria-hidden="true" className="card-title-icon" size={20} />Detail masalah</h2><dl className="detail-grid mt-5"><div><dt>Domain layanan</dt><dd>{String(ticket.service_domain_name)}</dd></div><div><dt>Lokasi</dt><dd>{ticket.room_name ? `${String(ticket.building_name)} - ${String(ticket.room_name)}` : "Layanan jarak jauh"}{ticket.room_id && actor.role === "COORDINATOR" ? <Link className="mt-1 block text-sm font-semibold text-[var(--accent-strong)]" href={`/app/rooms/${String(ticket.room_id)}`}>Riwayat ruangan</Link> : null}</dd></div><div><dt>Fasilitas</dt><dd>{ticket.facility_name ? String(ticket.facility_name) : "Tidak ditentukan"}</dd></div><div><dt>Kategori</dt><dd>{ticket.category_name ? String(ticket.category_name) : "Belum ditriage"}</dd></div><div><dt>Prioritas</dt><dd>{ticket.priority ? labelOf(priorityLabels, ticket.priority) : "Belum ditentukan"}</dd></div><div><dt>{activeAssignment || !detail.assignments.length ? "Pelaksana aktif" : "Pelaksana terakhir"}</dt><dd>{activeAssignment ? assignmentLabel(activeAssignment.handler_snapshot) : detail.assignments[0] ? assignmentLabel(detail.assignments[0].handler_snapshot) : "Belum ditetapkan"}{vendor ? <VendorContact ticketNumber={String(ticket.ticket_number)} vendor={vendor} /> : null}</dd></div>{followers ? <div><dt>Terdampak</dt><dd>{followers + 1} orang ({followers} mengikuti laporan ini)</dd></div> : null}{duplicates ? <div><dt>Laporan duplikat</dt><dd>{duplicates} laporan lain ditangani melalui laporan ini</dd></div> : null}</dl><p className="mt-5 whitespace-pre-wrap leading-7">{String(ticket.description)}</p></section>
        {duplicateOf ? <DuplicateNotice canOpen={actor.role === "COORDINATOR"} target={duplicateOf} /> : null}
        {ticket.status === "CLOSED" || feedback || followUpHref ? <TicketFeedback canRate={canRate} feedback={feedback} followUpHref={followUpHref} ticketId={ticketId} /> : null}
        <TicketTabs initial={initialTab} tabs={tabs} />
      </div>
      <div className="lg:sticky lg:top-6"><TicketActions role={actor.role} recordsWork={recordsWork} duplicateOptions={duplicateOptions} ticketId={ticketId} status={String(ticket.status)} version={Number(ticket.version)} buildingId={ticket.building_id ? String(ticket.building_id) : undefined} categoryId={ticket.category_id ? String(ticket.category_id) : undefined} serviceDomainId={String(ticket.service_domain_id)} pendingResolutionId={pendingResolution ? String(pendingResolution.id) : undefined} verifiesOwnResult={verifiesOwnResult} originType={String(ticket.origin_type)} targetAt={ticket.target_at ? (ticket.target_at as Date).toISOString() : undefined} /></div>
    </div>
  </div>;
}
