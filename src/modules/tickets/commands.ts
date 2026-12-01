import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { labelOf, ticketStatusLabels } from "@/lib/labels";
import { createNotification, notifyTicketStakeholders } from "@/modules/notifications/service";
import type {
  assignmentSchema,
  commentSchema,
  createTicketSchema,
  duplicateSchema,
  informationReplySchema,
  resolutionSchema,
  transitionSchema,
  triageSchema,
  verificationSchema,
  workLogSchema,
} from "@/modules/tickets/schemas";
import { assertExpectedVersion, reporterCanCancel, type TicketStatus } from "@/modules/tickets/domain";
import { assertMayVerify } from "@/modules/tickets/verification-rule";
import { activeAssignment, canRecordWork, type ActiveAssignment } from "@/modules/tickets/work-handler";
import type { z } from "zod";

type CreateTicketInput = z.infer<typeof createTicketSchema>;
type TriageInput = z.infer<typeof triageSchema>;
type DuplicateInput = z.infer<typeof duplicateSchema>;
type AssignmentInput = z.infer<typeof assignmentSchema>;
type TransitionInput = z.infer<typeof transitionSchema>;
type WorkLogInput = z.infer<typeof workLogSchema>;
type ResolutionInput = z.infer<typeof resolutionSchema>;
type VerificationInput = z.infer<typeof verificationSchema>;
type CommentInput = z.infer<typeof commentSchema>;
type InformationReplyInput = z.infer<typeof informationReplySchema>;

export type TicketSummary = {
  id: string;
  ticket_number: string;
  title: string;
  status: string;
  priority: string | null;
  urgent_flag: boolean;
  version: number;
  submitted_at: Date;
};

type LockedTicket = {
  id: string;
  ticket_number: string;
  title: string;
  reporter_id: string;
  status: TicketStatus;
  version: number;
  origin_type: string;
};

async function lockedTicket(tx: TransactionSql, ticketId: string): Promise<LockedTicket> {
  const rows = await tx<Array<LockedTicket>>`
    select id, ticket_number, title, reporter_id, status, version, origin_type
    from app.tickets where id = ${ticketId} for update
  `;
  if (rows[0]) return rows[0];
  // FOR UPDATE also applies the actor's UPDATE policy, so a report that has moved
  // past the stages its reporter may change comes back empty although they can read it.
  await readTicket(tx, ticketId);
  throw new ApiError(409, "INVALID_TICKET_STATE", "Status laporan sudah berubah sehingga tindakan ini tidak tersedia lagi. Muat ulang halaman.");
}

async function readTicket(tx: TransactionSql, ticketId: string): Promise<LockedTicket> {
  const rows = await tx<Array<LockedTicket>>`
    select id, ticket_number, title, reporter_id, status, version, origin_type
    from app.tickets where id = ${ticketId}
  `;
  if (!rows[0]) throw new ApiError(404, "TICKET_NOT_FOUND", "Laporan tidak ditemukan.");
  return rows[0];
}

function assertActiveHandler(actor: Actor, assignment: ActiveAssignment | null): asserts assignment is ActiveAssignment {
  if (!assignment) throw new ApiError(409, "ACTIVE_ASSIGNMENT_REQUIRED", "Tidak ada penugasan aktif.");
  if (canRecordWork(actor, assignment)) return;
  if (actor.role === "COORDINATOR") {
    throw new ApiError(403, "INTERNAL_WORK_BY_TECHNICIAN", "Pekerjaan penugasan internal dicatat oleh teknisi yang ditugaskan. Ganti pelaksana bila teknisi berhalangan.");
  }
  throw new ApiError(403, "NOT_ACTIVE_HANDLER", "Penugasan ini tidak lagi menjadi tanggung jawab Anda.");
}

async function history(
  tx: TransactionSql,
  actor: Actor,
  ticketId: string,
  from: TicketStatus,
  to: TicketStatus,
  requestId: string,
  reason?: string,
) {
  await tx`
    insert into app.ticket_status_histories (ticket_id, changed_by, from_status, to_status, reason, request_id)
    values (${ticketId}, ${actor.id}, ${from}, ${to}, ${reason ?? null}, ${requestId})
  `;
}

async function audit(
  tx: TransactionSql,
  actor: Actor,
  ticketId: string,
  action: string,
  resourceType: string,
  resourceId: string,
  changes: Record<string, unknown>,
  requestId: string,
) {
  await tx`
    insert into app.activity_logs (actor_id, ticket_id, action, resource_type, resource_id, safe_changes, request_id)
    values (${actor.id}, ${ticketId}, ${action}, ${resourceType}, ${resourceId}, ${tx.json(changes as never)}, ${requestId})
  `;
}

async function linkAttachments(
  tx: TransactionSql,
  actor: Actor,
  ids: string[],
  purpose: "REPORT" | "WORK_LOG" | "RESOLUTION",
  ticketId: string,
  parentId?: string,
) {
  if (!ids.length) return;
  const linked = await tx<Array<{ id: string }>>`
    update app.attachments
    set status = 'LINKED', ticket_id = ${ticketId},
      work_log_id = ${purpose === "WORK_LOG" ? (parentId ?? null) : null},
      resolution_id = ${purpose === "RESOLUTION" ? (parentId ?? null) : null},
      linked_at = clock_timestamp()
    where id in ${tx(ids)} and uploaded_by = ${actor.id} and purpose = ${purpose} and status = 'VALIDATED'
    returning id
  `;
  if (linked.length !== ids.length) {
    throw new ApiError(422, "INVALID_ATTACHMENT", "Satu atau lebih lampiran tidak dapat dikaitkan.");
  }
}

/** A follow-up report may only point at a ticket the reporter can see, which RLS limits to their own. */
export async function assertRelatedTicket(tx: TransactionSql, relatedTicketId: string | null | undefined) {
  if (!relatedTicketId) return;
  const rows = await tx`select id from app.tickets where id = ${relatedTicketId}`;
  if (!rows[0]) throw new ApiError(422, "INVALID_RELATED_TICKET", "Laporan rujukan tidak ditemukan.");
}

export async function createTicket(
  tx: TransactionSql,
  actor: Actor,
  input: CreateTicketInput,
  requestId: string,
): Promise<TicketSummary> {
  const location = await tx<
    Array<{
      room_id: string;
      room_code: string;
      room_name: string;
      building_code: string;
      building_name: string;
      facility_id: string | null;
      facility_code: string | null;
      facility_name: string | null;
    }>
  >`
    select room.id as room_id, room.code as room_code, room.name as room_name,
      building.code as building_code, building.name as building_name,
      facility.id as facility_id, facility.asset_code as facility_code, facility.name as facility_name
    from app.rooms room
    join app.buildings building on building.id = room.building_id
    left join app.facilities facility on facility.id = ${input.facility_id ?? null} and facility.room_id = room.id and facility.is_active
    where room.id = ${input.room_id} and room.is_active and building.is_active
      and (${input.facility_id ?? null}::uuid is null or facility.id is not null)
    limit 1
  `;
  if (!location[0]) throw new ApiError(422, "INVALID_LOCATION", "Lokasi atau fasilitas tidak aktif.");

  const snapshot = {
    building: { code: location[0].building_code, name: location[0].building_name },
    room: { code: location[0].room_code, name: location[0].room_name },
    facility: location[0].facility_id
      ? { code: location[0].facility_code, name: location[0].facility_name }
      : null,
  };

  await assertRelatedTicket(tx, input.related_ticket_id);
  const rows = await tx<Array<TicketSummary>>`
    insert into app.tickets
      (reporter_id, room_id, facility_id, title, description, urgent_flag, location_snapshot, related_ticket_id)
    values
      (${actor.id}, ${input.room_id}, ${input.facility_id ?? null}, ${input.title}, ${input.description},
       ${input.urgent_flag}, ${tx.json(snapshot)}, ${input.related_ticket_id ?? null})
    returning id, ticket_number, title, status, priority, urgent_flag, version, submitted_at
  `;
  const ticket = rows[0];

  if (input.attachment_ids.length) {
    const linked = await tx<Array<{ id: string }>>`
      update app.attachments
      set status = 'LINKED', ticket_id = ${ticket.id}, linked_at = clock_timestamp()
      where id in ${tx(input.attachment_ids)} and uploaded_by = ${actor.id}
        and purpose = 'REPORT' and status = 'VALIDATED'
      returning id
    `;
    if (linked.length !== input.attachment_ids.length) {
      throw new ApiError(422, "INVALID_ATTACHMENT", "Satu atau lebih lampiran tidak dapat dikaitkan.");
    }
  }

  await tx`
    insert into app.ticket_status_histories (ticket_id, changed_by, from_status, to_status, request_id)
    values (${ticket.id}, ${actor.id}, null, 'SUBMITTED', ${requestId})
  `;
  await tx`
    insert into app.activity_logs (actor_id, ticket_id, action, resource_type, resource_id, safe_changes, request_id)
    values (${actor.id}, ${ticket.id}, 'TICKET_CREATED', 'ticket', ${ticket.id},
      ${tx.json({ urgent_flag: input.urgent_flag, attachment_count: input.attachment_ids.length })}, ${requestId})
  `;
  await notifyTicketStakeholders(tx, {
    actorId: actor.id,
    ticketId: ticket.id,
    eventKey: `TICKET:SUBMITTED:${ticket.id}`,
    title: `Laporan baru ${ticket.ticket_number}`,
    body: ticket.title,
    includeCoordinators: true,
  });
  return ticket;
}

export async function triageTicket(
  tx: TransactionSql,
  actor: Actor,
  ticketId: string,
  input: TriageInput,
  requestId: string,
) {
  const ticket = await lockedTicket(tx, ticketId);
  assertExpectedVersion(ticket.version, input.expected_version);
  if (ticket.status !== "SUBMITTED") {
    throw new ApiError(409, "INVALID_TICKET_STATE", "Hanya laporan berstatus Dikirim yang dapat ditriage.");
  }

  let next: TicketStatus;
  let reason: string | undefined;
  if (input.action === "REQUEST_INFORMATION") {
    // A readiness ticket's reporter is the staff member who ran the check, and only
    // reporters can answer, so the ticket would stay in NEED_INFORMATION for good.
    if (ticket.origin_type === "READINESS") {
      throw new ApiError(422, "INFORMATION_REQUEST_UNAVAILABLE", "Laporan dari pemeriksaan kesiapan tidak memiliki pelapor yang dapat menjawab. Gunakan komentar untuk berkoordinasi dengan pemeriksa.");
    }
    next = "NEED_INFORMATION";
    reason = input.question;
    await tx`
      insert into app.ticket_comments (ticket_id, author_id, comment_type, visibility, body)
      values (${ticketId}, ${actor.id}, 'INFO_REQUEST', 'PUBLIC', ${input.question})
    `;
    await tx`update app.tickets set status = ${next}, version = version + 1 where id = ${ticketId}`;
  } else if (input.action === "REJECT") {
    next = "REJECTED";
    reason = input.reason;
    await tx`
      update app.tickets set status = ${next}, terminal_reason = ${reason}, terminated_at = clock_timestamp(), version = version + 1
      where id = ${ticketId}
    `;
  } else {
    next = "TRIAGED";
    const categories = await tx<Array<{ service_domain_id: string }>>`
      select service_domain_id from app.ticket_categories
      where id = ${input.category_id} and is_active
      limit 1
    `;
    if (!categories[0]) throw new ApiError(422, "INVALID_TICKET_CATEGORY", "Kategori laporan tidak tersedia.");
    await tx`
      update app.tickets set status = ${next}, category_id = ${input.category_id},
        service_domain_id = ${categories[0].service_domain_id}, priority = ${input.priority},
        first_triaged_at = coalesce(first_triaged_at, clock_timestamp()), version = version + 1
      where id = ${ticketId}
    `;
  }
  await history(tx, actor, ticketId, ticket.status, next, requestId, reason);
  await audit(tx, actor, ticketId, `TICKET_${input.action}`, "ticket", ticketId, { from: ticket.status, to: next }, requestId);
  await notifyTicketStakeholders(tx, {
    actorId: actor.id,
    ticketId,
    eventKey: `TICKET:${input.action}:${requestId}`,
    title: input.action === "REQUEST_INFORMATION" ? `Informasi diperlukan untuk ${ticket.ticket_number}` : `Status ${ticket.ticket_number} diperbarui`,
    body: reason ?? `Status laporan kini: ${labelOf(ticketStatusLabels, next)}.`,
    includeReporter: true,
  });
  return { id: ticketId, status: next, version: ticket.version + 1 };
}

/**
 * PRD FR-022 / BR-024: rejects a new report that repeats an open one. Nothing is
 * merged and the reporter gains no access to the main report; the database
 * re-checks the reference and locks the main report against crossed marks.
 */
export async function markDuplicate(
  tx: TransactionSql,
  actor: Actor,
  ticketId: string,
  input: DuplicateInput,
  requestId: string,
) {
  const ticket = await lockedTicket(tx, ticketId);
  assertExpectedVersion(ticket.version, input.expected_version);
  if (ticket.status !== "SUBMITTED") {
    throw new ApiError(409, "INVALID_TICKET_STATE", "Hanya laporan berstatus Dikirim yang dapat ditandai duplikat.");
  }
  const targets = await tx<Array<{ id: string; ticket_number: string; status: TicketStatus; same_service: boolean }>>`
    select target.id, target.ticket_number, target.status, target.service_domain_id = source.service_domain_id as same_service
    from app.tickets source
    join app.tickets target
      on target.id = ${input.duplicate_of_ticket_id ?? null}::uuid
      or upper(target.ticket_number) = upper(${input.duplicate_of_ticket_number ?? null}::text)
    where source.id = ${ticketId}
    limit 1
  `;
  const target = targets[0];
  if (!target) throw new ApiError(422, "INVALID_DUPLICATE_TARGET", "Laporan utama tidak ditemukan. Periksa nomornya.");
  if (target.id === ticketId) {
    throw new ApiError(422, "INVALID_DUPLICATE_TARGET", "Laporan tidak dapat menjadi duplikat dari dirinya sendiri.");
  }
  if (["CLOSED", "REJECTED", "CANCELLED"].includes(target.status)) {
    throw new ApiError(422, "INVALID_DUPLICATE_TARGET", "Laporan utama sudah berakhir. Pilih laporan yang masih ditangani.");
  }
  if (!target.same_service) {
    throw new ApiError(422, "INVALID_DUPLICATE_TARGET", "Laporan utama harus berasal dari layanan yang sama.");
  }

  await tx`
    update app.tickets
    set status = 'REJECTED', duplicate_of_ticket_id = ${target.id}, terminal_reason = ${input.reason},
      terminated_at = clock_timestamp(), version = version + 1
    where id = ${ticketId}
  `;
  await history(tx, actor, ticketId, "SUBMITTED", "REJECTED", requestId, `Duplikat dari ${target.ticket_number}: ${input.reason}`);
  await audit(tx, actor, ticketId, "TICKET_DUPLICATE", "ticket", ticketId,
    { from: "SUBMITTED", to: "REJECTED", duplicate_of_ticket_id: target.id }, requestId);
  await notifyTicketStakeholders(tx, {
    actorId: actor.id,
    ticketId,
    eventKey: `TICKET:DUPLICATE:${ticketId}`,
    title: `${ticket.ticket_number} ditangani bersama ${target.ticket_number}`,
    body: "Masalah yang sama sudah dilaporkan dan sedang ditangani melalui laporan lain. Buka laporan Anda untuk mengikuti perkembangannya.",
    includeReporter: true,
  });
  return {
    id: ticketId, status: "REJECTED" as const, version: ticket.version + 1,
    duplicate_of_ticket_id: target.id, duplicate_of_ticket_number: target.ticket_number,
  };
}

export async function supplyInformation(
  tx: TransactionSql,
  actor: Actor,
  ticketId: string,
  input: InformationReplyInput,
  requestId: string,
) {
  const ticket = await lockedTicket(tx, ticketId);
  assertExpectedVersion(ticket.version, input.expected_version);
  if (ticket.reporter_id !== actor.id || ticket.status !== "NEED_INFORMATION") {
    throw new ApiError(409, "INVALID_TICKET_STATE", "Laporan tidak sedang menunggu informasi dari Anda.");
  }
  await tx`
    insert into app.ticket_comments (ticket_id, author_id, comment_type, visibility, body)
    values (${ticketId}, ${actor.id}, 'INFO_REPLY', 'PUBLIC', ${input.body})
  `;
  await linkAttachments(tx, actor, input.attachment_ids, "REPORT", ticketId);
  await tx`update app.tickets set status = 'SUBMITTED', version = version + 1 where id = ${ticketId}`;
  await history(tx, actor, ticketId, "NEED_INFORMATION", "SUBMITTED", requestId, "Informasi dilengkapi pelapor");
  await notifyTicketStakeholders(tx, {
    actorId: actor.id,
    ticketId,
    eventKey: `TICKET:INFORMATION_SUPPLIED:${requestId}`,
    title: `Informasi ${ticket.ticket_number} telah dilengkapi`,
    body: "Pelapor telah mengirim informasi tambahan.",
    includeCoordinators: true,
  });
  return { id: ticketId, status: "SUBMITTED" as const, version: ticket.version + 1 };
}

export async function assignTicket(
  tx: TransactionSql,
  actor: Actor,
  ticketId: string,
  input: AssignmentInput,
  requestId: string,
) {
  const ticket = await lockedTicket(tx, ticketId);
  assertExpectedVersion(ticket.version, input.expected_version);
  if (!["TRIAGED", "ASSIGNED", "IN_PROGRESS", "WAITING"].includes(ticket.status)) {
    throw new ApiError(409, "INVALID_TICKET_STATE", "Laporan belum siap ditugaskan.");
  }
  const previous = await activeAssignment(tx, ticketId);
  if (previous && !input.reason) {
    throw new ApiError(422, "REASSIGNMENT_REASON_REQUIRED", "Alasan pergantian pelaksana wajib diisi.");
  }
  if (previous) {
    if (previous.technician_user_id) {
      await createNotification(tx, {
        recipientId: previous.technician_user_id,
        type: "TICKET_UPDATE",
        resourceType: "TICKET",
        resourceId: ticketId,
        ticketId,
        assignmentId: previous.id,
        eventKey: `ASSIGNMENT:RELEASED:${previous.id}`,
        title: `Penugasan ${ticket.ticket_number} dialihkan`,
        body: `Laporan ini dialihkan ke pelaksana lain. Alasan: ${input.reason}`,
        actionUrl: `/app/tickets/${ticketId}`,
      });
    }
    await tx`
      update app.ticket_assignments
      set status = 'REASSIGNED', ended_at = clock_timestamp(), end_reason = ${input.reason ?? null}
      where id = ${previous.id}
    `;
  }

  let snapshot: Record<string, unknown>;
  let internalId: string | null = null;
  let internalUserId: string | null = null;
  let vendorId: string | null = null;
  let externalId: string | null = null;
  if (input.handler_type === "INTERNAL") {
    const person = await tx<Array<{ id: string; name: string; user_id: string }>>`
      select technician.id, technician.name, technician.user_id
      from app.technicians technician
      join app.technician_ticket_categories technician_category
        on technician_category.technician_id = technician.id
      join app.tickets target on target.id = ${ticketId}
      join app.ticket_categories category on category.id = target.category_id
      where technician.id = ${input.internal_technician_id}
        and technician.type = 'INTERNAL'
        and technician.is_active
        and technician_category.ticket_category_id = target.category_id
        and (
          not category.requires_building_scope
          or exists (
            select 1
            from app.rooms room
            join app.technician_buildings technician_building
              on technician_building.building_id = room.building_id
            where room.id = target.room_id
              and technician_building.technician_id = technician.id
          )
        )
    `;
    if (!person[0]) throw new ApiError(422, "INVALID_TECHNICIAN_SCOPE", "Petugas tidak aktif atau tidak sesuai dengan kategori dan cakupan lokasi.");
    internalId = person[0].id;
    internalUserId = person[0].user_id;
    snapshot = { type: "INTERNAL", technician_name: person[0].name };
  } else {
    const handler = await tx<Array<{ vendor_id: string; vendor_name: string; technician_id: string | null; technician_name: string | null }>>`
      select vendor.id as vendor_id, vendor.name as vendor_name,
        technician.id as technician_id, technician.name as technician_name
      from app.vendors vendor
      left join app.technicians technician on technician.id = ${input.external_technician_id ?? null}
        and technician.vendor_id = vendor.id and technician.type = 'EXTERNAL' and technician.is_active
      where vendor.id = ${input.vendor_id} and vendor.is_active
        and (${input.external_technician_id ?? null}::uuid is null or technician.id is not null)
    `;
    if (!handler[0]) throw new ApiError(422, "INVALID_VENDOR", "Vendor atau personel eksternal tidak aktif.");
    vendorId = handler[0].vendor_id;
    externalId = handler[0].technician_id;
    snapshot = { type: "EXTERNAL", vendor_name: handler[0].vendor_name, technician_name: handler[0].technician_name };
  }

  const assignments = await tx<Array<{ id: string }>>`
    insert into app.ticket_assignments
      (ticket_id, handler_type, internal_technician_id, vendor_id, external_technician_id,
       assigned_by, previous_assignment_id, reason, handler_snapshot)
    values
      (${ticketId}, ${input.handler_type}, ${internalId}, ${vendorId}, ${externalId},
       ${actor.id}, ${previous?.id ?? null}, ${input.reason ?? null}, ${tx.json(snapshot as never)})
    returning id
  `;
  if (internalUserId) {
    await createNotification(tx, {
      recipientId: internalUserId,
      type: "ASSIGNMENT",
      resourceType: "TICKET",
      resourceId: ticketId,
      ticketId,
      assignmentId: assignments[0].id,
      eventKey: `ASSIGNMENT:${assignments[0].id}`,
      title: `Penugasan baru ${ticket.ticket_number}`,
      body: `Anda ditugaskan menangani: ${ticket.title}`,
      actionUrl: `/app/tickets/${ticketId}`,
    });
  }
  await tx`update app.tickets set status = 'ASSIGNED', version = version + 1 where id = ${ticketId}`;
  await history(tx, actor, ticketId, ticket.status, "ASSIGNED", requestId, input.reason);
  await audit(tx, actor, ticketId, previous ? "TICKET_REASSIGNED" : "TICKET_ASSIGNED", "assignment", assignments[0].id,
    { handler_type: input.handler_type, previous_assignment_id: previous?.id ?? null }, requestId);
  await notifyTicketStakeholders(tx, {
    actorId: actor.id,
    ticketId,
    eventKey: `TICKET:ASSIGNED:${assignments[0].id}`,
    title: `${ticket.ticket_number} telah ditugaskan`,
    body: "Koordinator telah menetapkan pelaksana laporan Anda.",
    includeReporter: true,
  });
  return { id: assignments[0].id, ticket_id: ticketId, status: "ACTIVE" as const, ticket_status: "ASSIGNED" as const, version: ticket.version + 1 };
}

export async function transitionTicket(
  tx: TransactionSql,
  actor: Actor,
  ticketId: string,
  input: TransitionInput,
  requestId: string,
) {
  const ticket = await lockedTicket(tx, ticketId);
  assertExpectedVersion(ticket.version, input.expected_version);
  const assignment = await activeAssignment(tx, ticketId);
  let next: TicketStatus;
  let reason: string | undefined;

  if (input.action === "START") {
    if (ticket.status !== "ASSIGNED") throw new ApiError(409, "INVALID_TICKET_STATE", "Pekerjaan hanya dapat dimulai saat laporan berstatus Ditugaskan.");
    assertActiveHandler(actor, assignment);
    next = "IN_PROGRESS";
    await tx`update app.tickets set status = ${next}, first_started_at = coalesce(first_started_at, clock_timestamp()), version = version + 1 where id = ${ticketId}`;
  } else if (input.action === "WAIT") {
    if (ticket.status !== "IN_PROGRESS") throw new ApiError(409, "INVALID_TICKET_STATE", "Pekerjaan harus aktif sebelum ditunda.");
    assertActiveHandler(actor, assignment);
    next = "WAITING";
    reason = input.description;
    await tx`
      insert into app.work_logs (assignment_id, recorded_by, event_type, visibility, description, wait_reason_code, occurred_at, performer_snapshot)
      values (${assignment.id}, ${actor.id}, 'WAIT', 'PUBLIC', ${input.description}, ${input.reason_code}, clock_timestamp(), ${tx.json(assignment.handler_snapshot as never)})
    `;
    await tx`update app.tickets set status = ${next}, version = version + 1 where id = ${ticketId}`;
  } else if (input.action === "RESUME") {
    if (ticket.status !== "WAITING") throw new ApiError(409, "INVALID_TICKET_STATE", "Pekerjaan hanya dapat dilanjutkan saat laporan berstatus Menunggu.");
    assertActiveHandler(actor, assignment);
    next = "IN_PROGRESS";
    reason = input.description;
    await tx`
      insert into app.work_logs (assignment_id, recorded_by, event_type, visibility, description, occurred_at, performer_snapshot)
      values (${assignment.id}, ${actor.id}, 'RESUME', 'PUBLIC', ${input.description}, clock_timestamp(), ${tx.json(assignment.handler_snapshot as never)})
    `;
    await tx`update app.tickets set status = ${next}, version = version + 1 where id = ${ticketId}`;
  } else {
    if (actor.role === "REPORTER" && (ticket.reporter_id !== actor.id || !reporterCanCancel(ticket.status))) {
      throw new ApiError(403, "CANCELLATION_NOT_ALLOWED", "Laporan tidak dapat Anda batalkan pada tahap ini.");
    }
    if (["CLOSED", "REJECTED", "CANCELLED", "RESOLVED"].includes(ticket.status)) {
      throw new ApiError(409, "INVALID_TICKET_STATE", "Laporan pada tahap ini tidak dapat dibatalkan.");
    }
    if (actor.role === "TECHNICIAN") throw new ApiError(403, "FORBIDDEN", "Teknisi tidak dapat membatalkan laporan.");
    next = "CANCELLED";
    reason = input.reason;
    if (assignment) {
      // Recipients are resolved from ACTIVE assignments, so the handler must be told before the assignment ends.
      await notifyTicketStakeholders(tx, {
        actorId: actor.id,
        ticketId,
        eventKey: `TICKET:${input.action}:${requestId}`,
        title: `Status ${ticket.ticket_number}: ${labelOf(ticketStatusLabels, next)}`,
        body: input.reason,
        includeTechnician: true,
      });
      await tx`
        update app.ticket_assignments set status = 'CANCELLED', ended_at = clock_timestamp(), end_reason = ${input.reason}
        where id = ${assignment.id}
      `;
    }
    await tx`
      update app.tickets set status = ${next}, terminal_reason = ${input.reason}, terminated_at = clock_timestamp(), version = version + 1
      where id = ${ticketId}
    `;
  }
  await history(tx, actor, ticketId, ticket.status, next, requestId, reason);
  await audit(tx, actor, ticketId, `TICKET_${input.action}`, "ticket", ticketId, { from: ticket.status, to: next }, requestId);
  await notifyTicketStakeholders(tx, {
    actorId: actor.id,
    ticketId,
    eventKey: `TICKET:${input.action}:${requestId}`,
    title: `Status ${ticket.ticket_number}: ${labelOf(ticketStatusLabels, next)}`,
    body: reason ?? "Status pekerjaan telah diperbarui.",
    includeReporter: true,
    includeCoordinators: true,
    includeTechnician: true,
  });
  return { id: ticketId, status: next, version: ticket.version + 1 };
}

export async function addWorkLog(
  tx: TransactionSql,
  actor: Actor,
  ticketId: string,
  input: WorkLogInput,
  requestId: string,
) {
  const ticket = await lockedTicket(tx, ticketId);
  if (ticket.status !== "IN_PROGRESS") throw new ApiError(409, "INVALID_TICKET_STATE", "Catatan pekerjaan hanya dapat ditambahkan saat laporan berstatus Dikerjakan.");
  const assignment = await activeAssignment(tx, ticketId);
  assertActiveHandler(actor, assignment);
  const rows = await tx<Array<{ id: string; recorded_at: Date }>>`
    insert into app.work_logs (assignment_id, recorded_by, event_type, visibility, description, occurred_at, performer_snapshot)
    values (${assignment.id}, ${actor.id}, ${input.event_type}, ${input.visibility}, ${input.description}, ${input.occurred_at}, ${tx.json(assignment.handler_snapshot as never)})
    returning id, recorded_at
  `;
  await linkAttachments(tx, actor, input.attachment_ids, "WORK_LOG", ticketId, rows[0].id);
  await audit(tx, actor, ticketId, "WORK_LOG_CREATED", "work_log", rows[0].id, { event_type: input.event_type, visibility: input.visibility }, requestId);
  await notifyTicketStakeholders(tx, {
    actorId: actor.id,
    ticketId,
    eventKey: `TICKET:WORK_LOG:${rows[0].id}`,
    title: `Aktivitas baru pada ${ticket.ticket_number}`,
    body: input.description,
    includeReporter: input.visibility === "PUBLIC",
    includeCoordinators: true,
    includeTechnician: true,
  });
  return { ...rows[0], ticket_id: ticketId };
}

export async function submitResolution(
  tx: TransactionSql,
  actor: Actor,
  ticketId: string,
  input: ResolutionInput,
  requestId: string,
) {
  const ticket = await lockedTicket(tx, ticketId);
  assertExpectedVersion(ticket.version, input.expected_version);
  if (ticket.status !== "IN_PROGRESS") throw new ApiError(409, "INVALID_TICKET_STATE", "Hasil hanya dapat diajukan saat laporan berstatus Dikerjakan.");
  const assignment = await activeAssignment(tx, ticketId);
  assertActiveHandler(actor, assignment);
  const rows = await tx<Array<{ id: string; status: "PENDING"; recorded_at: Date }>>`
    insert into app.resolutions
      (ticket_id, assignment_id, recorded_by, finding, action_summary, test_result, no_photo_reason, occurred_at, performer_snapshot)
    values
      (${ticketId}, ${assignment.id}, ${actor.id}, ${input.finding ?? null}, ${input.action_summary}, ${input.test_result},
       ${input.no_photo_reason ?? null}, ${input.occurred_at}, ${tx.json(assignment.handler_snapshot as never)})
    returning id, status, recorded_at
  `;
  await linkAttachments(tx, actor, input.attachment_ids, "RESOLUTION", ticketId, rows[0].id);
  await tx`update app.tickets set status = 'RESOLVED', version = version + 1 where id = ${ticketId}`;
  await history(tx, actor, ticketId, "IN_PROGRESS", "RESOLVED", requestId, "Hasil pekerjaan diajukan untuk verifikasi");
  await audit(tx, actor, ticketId, "RESOLUTION_SUBMITTED", "resolution", rows[0].id, { photo_count: input.attachment_ids.length }, requestId);
  await notifyTicketStakeholders(tx, {
    actorId: actor.id,
    ticketId,
    eventKey: `TICKET:RESOLUTION:${rows[0].id}`,
    title: `Pekerjaan ${ticket.ticket_number} menunggu verifikasi`,
    body: input.action_summary,
    includeReporter: true,
    includeCoordinators: true,
  });
  return { ...rows[0], ticket_id: ticketId, ticket_status: "RESOLVED" as const, version: ticket.version + 1 };
}

export async function verifyResolution(
  tx: TransactionSql,
  actor: Actor,
  resolutionId: string,
  input: VerificationInput,
  requestId: string,
) {
  const resolutions = await tx<Array<{ id: string; ticket_id: string; assignment_id: string; status: string; recorded_by: string }>>`
    select id, ticket_id, assignment_id, status, recorded_by from app.resolutions where id = ${resolutionId} for update
  `;
  const resolution = resolutions[0];
  if (!resolution) throw new ApiError(404, "RESOLUTION_NOT_FOUND", "Pengajuan hasil tidak ditemukan.");
  if (resolution.status !== "PENDING") throw new ApiError(409, "RESOLUTION_ALREADY_VERIFIED", "Pengajuan hasil sudah diperiksa.");
  await assertMayVerify(tx, actor, resolution.recorded_by);
  const ticket = await lockedTicket(tx, resolution.ticket_id);
  assertExpectedVersion(ticket.version, input.expected_version);
  if (ticket.status !== "RESOLVED") throw new ApiError(409, "INVALID_TICKET_STATE", "Laporan tidak sedang menunggu verifikasi.");

  const verification = await tx<Array<{ id: string; recorded_at: Date }>>`
    insert into app.verifications (resolution_id, verified_by, decision, notes, verified_at)
    values (${resolution.id}, ${actor.id}, ${input.decision}, ${input.notes}, ${input.verified_at})
    returning id, recorded_at
  `;
  await tx`update app.resolutions set status = ${input.decision} where id = ${resolution.id}`;

  const next: TicketStatus = input.decision === "ACCEPTED" ? "CLOSED" : "IN_PROGRESS";
  await notifyTicketStakeholders(tx, {
    actorId: actor.id,
    ticketId: ticket.id,
    eventKey: `TICKET:VERIFICATION:${verification[0].id}`,
    title: input.decision === "ACCEPTED" ? `${ticket.ticket_number} telah selesai` : `Perbaikan ${ticket.ticket_number} perlu dilanjutkan`,
    body: input.notes,
    includeReporter: true,
    includeTechnician: true,
  });
  if (input.decision === "ACCEPTED") {
    await tx`
      update app.ticket_assignments set status = 'COMPLETED', ended_at = clock_timestamp(), end_reason = 'Hasil diterima koordinator'
      where id = ${resolution.assignment_id} and status = 'ACTIVE'
    `;
    await tx`
      update app.tickets set status = 'CLOSED', closed_at = clock_timestamp(), terminated_at = clock_timestamp(), version = version + 1
      where id = ${ticket.id}
    `;
  } else {
    await tx`update app.tickets set status = 'IN_PROGRESS', version = version + 1 where id = ${ticket.id}`;
  }
  await history(tx, actor, ticket.id, "RESOLVED", next, requestId, input.notes);
  await audit(tx, actor, ticket.id, "RESOLUTION_VERIFIED", "verification", verification[0].id, { decision: input.decision }, requestId);
  return { ...verification[0], decision: input.decision, ticket_id: ticket.id, ticket_status: next, version: ticket.version + 1 };
}

export async function addComment(
  tx: TransactionSql,
  actor: Actor,
  ticketId: string,
  input: CommentInput,
  requestId: string,
) {
  // A comment never changes the ticket. Reporters cannot lock their report once it moves
  // past the stages they may change (see lockedTicket), yet PRD FR-016 lets them comment
  // until it ends, so their check reads it without a lock. Staff keep the lock, which
  // orders a comment after a concurrent closure.
  const ticket = actor.role === "REPORTER" ? await readTicket(tx, ticketId) : await lockedTicket(tx, ticketId);
  if (["CLOSED", "REJECTED", "CANCELLED"].includes(ticket.status)) {
    throw new ApiError(409, "TERMINAL_TICKET", "Laporan yang sudah berakhir tidak menerima komentar baru.");
  }
  if (actor.role === "REPORTER" && input.visibility !== "PUBLIC") {
    throw new ApiError(403, "FORBIDDEN_VISIBILITY", "Pelapor hanya dapat membuat komentar publik pada laporan miliknya.");
  }
  if (actor.role === "TECHNICIAN") assertActiveHandler(actor, await activeAssignment(tx, ticketId));
  const rows = await tx<Array<{ id: string; created_at: Date }>>`
    insert into app.ticket_comments (ticket_id, author_id, comment_type, visibility, body)
    values (${ticketId}, ${actor.id}, 'GENERAL', ${input.visibility}, ${input.body})
    returning id, created_at
  `;
  await audit(tx, actor, ticketId, "COMMENT_CREATED", "ticket_comment", rows[0].id, { visibility: input.visibility }, requestId);
  await notifyTicketStakeholders(tx, {
    actorId: actor.id,
    ticketId,
    eventKey: `TICKET:COMMENT:${rows[0].id}`,
    title: `Komentar baru pada ${ticket.ticket_number}`,
    body: input.body,
    includeReporter: input.visibility === "PUBLIC",
    includeCoordinators: true,
    includeTechnician: true,
  });
  return { ...rows[0], ticket_id: ticketId, visibility: input.visibility };
}
