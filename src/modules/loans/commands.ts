import "server-only";

import type { z } from "zod";

import type { Actor } from "@/lib/auth/actor";
import type { TransactionSql } from "@/lib/db/transaction";
import { ApiError } from "@/lib/http/api-error";
import { createNotification, notifyTicketStakeholders } from "@/modules/notifications/service";
import type {
  cancelLoanSchema,
  changeEquipmentAssetStatusSchema,
  checkoutLoanSchema,
  createEquipmentAssetSchema,
  createEquipmentTypeSchema,
  createLoanSchema,
  loanDecisionSchema,
  reportLoanReturnSchema,
  returnLoanSchema,
} from "@/modules/loans/schemas";

type CreateLoanInput = z.infer<typeof createLoanSchema>;
type LoanDecisionInput = z.infer<typeof loanDecisionSchema>;
type CancelLoanInput = z.infer<typeof cancelLoanSchema>;
type CheckoutLoanInput = z.infer<typeof checkoutLoanSchema>;
type ReturnLoanInput = z.infer<typeof returnLoanSchema>;
type ReportLoanReturnInput = z.infer<typeof reportLoanReturnSchema>;
type CreateEquipmentTypeInput = z.infer<typeof createEquipmentTypeSchema>;
type CreateEquipmentAssetInput = z.infer<typeof createEquipmentAssetSchema>;
type ChangeEquipmentAssetStatusInput = z.infer<typeof changeEquipmentAssetStatusSchema>;

type LockedLoan = {
  id: string;
  requester_id: string;
  purpose: string;
  needed_from: Date;
  due_at: Date;
  status: string;
  version: number;
};

async function lockedLoan(tx: TransactionSql, loanId: string): Promise<LockedLoan> {
  const rows = await tx<Array<LockedLoan>>`
    select id, requester_id, purpose, needed_from, due_at, status, version
    from app.loan_requests where id = ${loanId} for update
  `;
  if (!rows[0]) throw new ApiError(404, "LOAN_NOT_FOUND", "Permintaan peminjaman tidak ditemukan.");
  return rows[0];
}

function assertVersion(actual: number, expected: number) {
  if (actual !== expected) throw new ApiError(409, "VERSION_CONFLICT", "Permintaan telah berubah. Muat ulang lalu coba kembali.");
}

async function addEvent(
  tx: TransactionSql,
  actor: Actor,
  loanId: string,
  eventType: string,
  details: Record<string, unknown>,
  requestId: string,
) {
  const rows = await tx<Array<{ id: string }>>`
    insert into app.loan_events (loan_request_id, actor_id, event_type, details, request_id)
    values (${loanId}, ${actor.id}, ${eventType}, ${tx.json(details as never)}, ${requestId})
    returning id
  `;
  return rows[0].id;
}

async function audit(
  tx: TransactionSql,
  actor: Actor,
  resourceId: string,
  action: string,
  changes: Record<string, unknown>,
  requestId: string,
  resourceType = "loan",
) {
  await tx`
    insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
    values (${actor.id}, ${action}, ${resourceType}, ${resourceId}, ${tx.json(changes as never)}, ${requestId})
  `;
}

async function notifyRequester(
  tx: TransactionSql,
  loan: LockedLoan,
  status: string,
  title: string,
  body: string,
) {
  await createNotification(tx, {
    recipientId: loan.requester_id,
    type: "LOAN_UPDATE",
    resourceType: "LOAN",
    resourceId: loan.id,
    eventKey: `LOAN:${status}:${loan.id}`,
    title,
    body,
    actionUrl: `/app/loans/${loan.id}`,
  });
}

export async function createLoanRequest(
  tx: TransactionSql,
  actor: Actor,
  input: CreateLoanInput,
  requestId: string,
) {
  const neededFrom = new Date(input.needed_from);
  const dueAt = new Date(input.due_at);
  if (neededFrom.getTime() <= Date.now()) {
    throw new ApiError(422, "LOAN_START_IN_PAST", "Waktu mulai peminjaman harus di masa mendatang.");
  }
  const types = await tx<Array<{ id: string; name: string; max_loan_days: number }>>`
    select id, name, max_loan_days
    from app.equipment_types
    where id in ${tx(input.items.map((item) => item.equipment_type_id))} and is_active
  `;
  if (types.length !== input.items.length) {
    throw new ApiError(422, "INVALID_EQUIPMENT_TYPE", "Satu atau lebih jenis alat tidak tersedia.");
  }
  const durationMs = dueAt.getTime() - neededFrom.getTime();
  const tooLong = types.find((type) => durationMs > type.max_loan_days * 86_400_000);
  if (tooLong) {
    throw new ApiError(422, "LOAN_DURATION_EXCEEDED", `${tooLong.name} maksimal dipinjam ${tooLong.max_loan_days} hari.`);
  }

  const rows = await tx<Array<{ id: string; status: string; version: number; created_at: Date }>>`
    insert into app.loan_requests (requester_id, purpose, needed_from, due_at)
    values (${actor.id}, ${input.purpose}, ${input.needed_from}, ${input.due_at})
    returning id, status, version, created_at
  `;
  const loan = rows[0];
  for (const item of input.items) {
    await tx`
      insert into app.loan_request_items (loan_request_id, equipment_type_id, quantity)
      values (${loan.id}, ${item.equipment_type_id}, ${item.quantity})
    `;
  }
  await addEvent(tx, actor, loan.id, "SUBMITTED", { item_count: input.items.length }, requestId);
  await audit(tx, actor, loan.id, "LOAN_SUBMITTED", { item_count: input.items.length }, requestId);

  const admins = await tx<Array<{ id: string }>>`
    select user_id as id from app.active_user_ids_for_role('ADMIN')
  `;
  for (const admin of admins) {
    await createNotification(tx, {
      recipientId: admin.id,
      type: "LOAN_SUBMITTED",
      resourceType: "LOAN",
      resourceId: loan.id,
      eventKey: `LOAN:SUBMITTED:${loan.id}`,
      title: "Permintaan peminjaman baru",
      body: input.purpose,
      actionUrl: `/app/loans/${loan.id}`,
    });
  }
  return loan;
}

export async function decideLoan(
  tx: TransactionSql,
  actor: Actor,
  loanId: string,
  input: LoanDecisionInput,
  requestId: string,
) {
  const loan = await lockedLoan(tx, loanId);
  assertVersion(loan.version, input.expected_version);
  if (loan.status !== "PENDING_APPROVAL") throw new ApiError(409, "INVALID_LOAN_STATE", "Permintaan tidak menunggu keputusan.");

  if (input.decision === "REJECT") {
    await tx`
      update app.loan_requests
      set status = 'REJECTED', decision_reason = ${input.reason}, decided_by = ${actor.id},
        decided_at = clock_timestamp(), version = version + 1
      where id = ${loan.id}
    `;
    await addEvent(tx, actor, loan.id, "REJECTED", { reason: input.reason }, requestId);
    await audit(tx, actor, loan.id, "LOAN_REJECTED", {}, requestId);
    await notifyRequester(tx, loan, "REJECTED", "Peminjaman ditolak", input.reason);
    return { id: loan.id, status: "REJECTED" as const, version: loan.version + 1 };
  }

  if (new Date(loan.due_at).getTime() <= Date.now()) {
    throw new ApiError(409, "LOAN_EXPIRED", "Batas pengembalian permintaan ini sudah lewat. Tolak permintaan agar pemohon dapat mengajukan ulang.");
  }
  const requested = await tx<Array<{ equipment_type_id: string; quantity: number }>>`
    select equipment_type_id, quantity from app.loan_request_items where loan_request_id = ${loan.id}
  `;
  const assets = await tx<Array<{ id: string; equipment_type_id: string; status: string; is_active: boolean }>>`
    select id, equipment_type_id, status, is_active
    from app.equipment_assets
    where id in ${tx(input.asset_ids)}
    for update
  `;
  if (assets.length !== input.asset_ids.length || assets.some((asset) => !asset.is_active || asset.status !== "AVAILABLE")) {
    throw new ApiError(409, "ASSET_UNAVAILABLE", "Satu atau lebih aset sudah tidak tersedia.");
  }
  for (const item of requested) {
    if (assets.filter((asset) => asset.equipment_type_id === item.equipment_type_id).length !== item.quantity) {
      throw new ApiError(422, "ALLOCATION_MISMATCH", "Jumlah aset terpilih harus sama dengan jumlah yang diminta untuk setiap jenis.");
    }
  }
  if (assets.length !== requested.reduce((total, item) => total + item.quantity, 0)) {
    throw new ApiError(422, "ALLOCATION_MISMATCH", "Aset terpilih tidak sesuai dengan permintaan.");
  }

  for (const asset of assets) {
    await tx`
      insert into app.loan_allocations
        (loan_request_id, asset_id, allocated_by, allocation_start, allocation_end)
      values (${loan.id}, ${asset.id}, ${actor.id}, ${loan.needed_from}, ${loan.due_at})
    `;
  }
  await tx`update app.equipment_assets set status = 'RESERVED' where id in ${tx(input.asset_ids)}`;
  await tx`
    update app.loan_requests
    set status = 'APPROVED', decision_reason = ${input.reason ?? null}, decided_by = ${actor.id},
      decided_at = clock_timestamp(), version = version + 1
    where id = ${loan.id}
  `;
  await addEvent(tx, actor, loan.id, "APPROVED", { asset_count: assets.length }, requestId);
  await audit(tx, actor, loan.id, "LOAN_APPROVED", { asset_count: assets.length }, requestId);
  await notifyRequester(tx, loan, "APPROVED", "Peminjaman disetujui", `${assets.length} aset telah dialokasikan untuk Anda.`);
  return { id: loan.id, status: "APPROVED" as const, version: loan.version + 1 };
}

export async function cancelLoan(
  tx: TransactionSql,
  actor: Actor,
  loanId: string,
  input: CancelLoanInput,
  requestId: string,
) {
  const loan = await lockedLoan(tx, loanId);
  assertVersion(loan.version, input.expected_version);
  if (!["PENDING_APPROVAL", "APPROVED"].includes(loan.status)) throw new ApiError(409, "INVALID_LOAN_STATE", "Peminjaman tidak dapat dibatalkan.");
  if (actor.role === "REPORTER" && loan.requester_id !== actor.id) throw new ApiError(404, "LOAN_NOT_FOUND", "Permintaan tidak ditemukan.");
  const allocations = await tx<Array<{ asset_id: string }>>`
    update app.loan_allocations set status = 'CANCELLED'
    where loan_request_id = ${loan.id} and status = 'ACTIVE'
    returning asset_id
  `;
  if (allocations.length) {
    await tx`update app.equipment_assets set status = 'AVAILABLE' where id in ${tx(allocations.map((item) => item.asset_id))}`;
  }
  await tx`
    update app.loan_requests set status = 'CANCELLED', cancelled_by = ${actor.id},
      cancellation_reason = ${input.reason}, cancelled_at = clock_timestamp(), version = version + 1
    where id = ${loan.id}
  `;
  await addEvent(tx, actor, loan.id, "CANCELLED", { reason: input.reason }, requestId);
  await audit(tx, actor, loan.id, "LOAN_CANCELLED", {}, requestId);
  if (actor.role === "ADMIN") {
    await notifyRequester(tx, loan, "CANCELLED", "Peminjaman dibatalkan Admin", input.reason);
  } else {
    const admins = await tx<Array<{ id: string }>>`select user_id as id from app.active_user_ids_for_role('ADMIN')`;
    for (const admin of admins) {
      await createNotification(tx, {
        recipientId: admin.id,
        type: "LOAN_UPDATE",
        resourceType: "LOAN",
        resourceId: loan.id,
        eventKey: `LOAN:CANCELLED:${loan.id}`,
        title: "Peminjaman dibatalkan pemohon",
        body: input.reason,
        actionUrl: `/app/loans/${loan.id}`,
      });
    }
  }
  return { id: loan.id, status: "CANCELLED" as const, version: loan.version + 1 };
}

export async function checkoutLoan(
  tx: TransactionSql,
  actor: Actor,
  loanId: string,
  input: CheckoutLoanInput,
  requestId: string,
) {
  const loan = await lockedLoan(tx, loanId);
  assertVersion(loan.version, input.expected_version);
  if (loan.status !== "APPROVED") throw new ApiError(409, "INVALID_LOAN_STATE", "Peminjaman belum siap diserahkan.");
  const allocations = await tx<Array<{ asset_id: string }>>`
    update app.loan_allocations allocation
    set checkout_condition = asset.condition
    from app.equipment_assets asset
    where allocation.loan_request_id = ${loan.id} and allocation.status = 'ACTIVE'
      and asset.id = allocation.asset_id and asset.status = 'RESERVED'
    returning allocation.asset_id
  `;
  if (!allocations.length) throw new ApiError(409, "ALLOCATION_REQUIRED", "Tidak ada alokasi aset aktif.");
  await tx`update app.equipment_assets set status = 'ON_LOAN' where id in ${tx(allocations.map((item) => item.asset_id))}`;
  await tx`
    update app.loan_requests set status = 'ON_LOAN', checked_out_by = ${actor.id},
      checked_out_at = clock_timestamp(), version = version + 1
    where id = ${loan.id}
  `;
  await addEvent(tx, actor, loan.id, "CHECKED_OUT", { asset_count: allocations.length }, requestId);
  await audit(tx, actor, loan.id, "LOAN_CHECKED_OUT", { asset_count: allocations.length }, requestId);
  await notifyRequester(tx, loan, "ON_LOAN", "Alat telah diserahkan", `${allocations.length} aset tercatat sedang Anda pinjam.`);
  return { id: loan.id, status: "ON_LOAN" as const, version: loan.version + 1 };
}

/**
 * The requester reports they are done, with photos, before handing the items
 * back. The loan stays ON_LOAN: the Admin still receives the items and records
 * each asset's condition with returnLoan.
 */
export async function reportLoanReturn(
  tx: TransactionSql,
  actor: Actor,
  loanId: string,
  input: ReportLoanReturnInput,
  requestId: string,
) {
  const loan = await lockedLoan(tx, loanId);
  if (loan.requester_id !== actor.id) throw new ApiError(403, "LOAN_FORBIDDEN", "Hanya pemohon yang dapat melaporkan selesai meminjam.");
  if (loan.status !== "ON_LOAN") throw new ApiError(409, "INVALID_LOAN_STATE", "Laporan selesai hanya dapat dikirim saat alat sedang dipinjam.");
  const existing = await tx`select id from app.loan_return_reports where loan_request_id = ${loan.id}`;
  if (existing[0]) throw new ApiError(409, "RETURN_ALREADY_REPORTED", "Laporan selesai untuk peminjaman ini sudah dikirim.");
  const reports = await tx<Array<{ id: string; reported_at: Date }>>`
    insert into app.loan_return_reports (loan_request_id, reported_by, notes)
    values (${loan.id}, ${actor.id}, ${input.notes})
    returning id, reported_at
  `;
  const report = reports[0];
  const linked = await tx<Array<{ id: string }>>`
    update app.attachments
    set status = 'LINKED', loan_return_report_id = ${report.id}, linked_at = clock_timestamp()
    where id in ${tx(input.attachment_ids)} and uploaded_by = ${actor.id} and purpose = 'LOAN_RETURN' and status = 'VALIDATED'
    returning id
  `;
  if (linked.length !== input.attachment_ids.length) {
    throw new ApiError(422, "INVALID_ATTACHMENT", "Satu atau lebih foto tidak dapat dikaitkan. Unggah ulang fotonya.");
  }
  await addEvent(tx, actor, loan.id, "RETURN_REPORTED", { photo_count: linked.length }, requestId);
  await audit(tx, actor, loan.id, "LOAN_RETURN_REPORTED", { photo_count: linked.length }, requestId);
  const admins = await tx<Array<{ id: string }>>`select user_id as id from app.active_user_ids_for_role('ADMIN')`;
  for (const admin of admins) {
    await createNotification(tx, {
      recipientId: admin.id,
      type: "LOAN_UPDATE",
      resourceType: "LOAN",
      resourceId: loan.id,
      eventKey: `LOAN:RETURN_REPORTED:${loan.id}`,
      title: "Pemohon selesai meminjam alat",
      body: `${input.notes.slice(0, 200)} Terima alatnya, lalu catat kondisi pengembalian.`,
      actionUrl: `/app/loans/${loan.id}`,
    });
  }
  return { id: report.id, loan_id: loan.id, reported_at: report.reported_at, photo_count: linked.length };
}

export async function returnLoan(
  tx: TransactionSql,
  actor: Actor,
  loanId: string,
  input: ReturnLoanInput,
  requestId: string,
) {
  const loan = await lockedLoan(tx, loanId);
  assertVersion(loan.version, input.expected_version);
  if (loan.status !== "ON_LOAN") throw new ApiError(409, "INVALID_LOAN_STATE", "Peminjaman tidak sedang aktif.");
  const allocations = await tx<Array<{ asset_id: string }>>`
    select asset_id from app.loan_allocations
    where loan_request_id = ${loan.id} and status = 'ACTIVE'
    for update
  `;
  const submittedIds = new Set(input.assets.map((asset) => asset.asset_id));
  if (allocations.length !== input.assets.length || allocations.some((allocation) => !submittedIds.has(allocation.asset_id))) {
    throw new ApiError(422, "RETURN_ASSET_MISMATCH", "Kondisi seluruh aset yang dipinjam harus dicatat.");
  }
  for (const returned of input.assets) {
    await tx`
      update app.loan_allocations
      set status = 'RETURNED', return_condition = ${returned.condition}, return_notes = ${returned.notes ?? null},
        returned_at = clock_timestamp()
      where loan_request_id = ${loan.id} and asset_id = ${returned.asset_id} and status = 'ACTIVE'
    `;
    await tx`
      update app.equipment_assets
      set condition = ${returned.condition}, status = ${returned.condition === "DAMAGED" ? "MAINTENANCE" : "AVAILABLE"}
      where id = ${returned.asset_id}
    `;
  }
  const damaged = input.assets.filter((asset) => asset.condition === "DAMAGED");
  const next = damaged.length ? "RETURNED_WITH_ISSUE" : "RETURNED";
  await tx`
    update app.loan_requests set status = ${next}, returned_by = ${actor.id},
      returned_at = clock_timestamp(), version = version + 1
    where id = ${loan.id}
  `;
  const eventId = await addEvent(tx, actor, loan.id, "RETURNED", { damaged_asset_count: damaged.length }, requestId);

  // One ticket per damaged asset: assets differ in category and home room, which
  // decide the coordinator queue and the technicians who may handle the repair.
  const issueTickets: Array<{ id: string; ticket_number: string }> = [];
  for (const asset of damaged) {
    const locations = await tx<Array<{
      category_id: string; room_id: string; room_code: string; room_name: string;
      building_code: string; building_name: string; asset_code: string; asset_name: string;
    }>>`
      select equipment_type.ticket_category_id as category_id, room.id as room_id,
        room.code as room_code, room.name as room_name, building.code as building_code,
        building.name as building_name, asset.asset_code, asset.name as asset_name
      from app.equipment_assets asset
      join app.equipment_types equipment_type on equipment_type.id = asset.equipment_type_id
      join app.rooms room on room.id = asset.home_room_id
      join app.buildings building on building.id = room.building_id
      where asset.id = ${asset.asset_id}
    `;
    const location = locations[0];
    const ticketRows = await tx<Array<{ id: string; ticket_number: string }>>`
      insert into app.tickets
        (reporter_id, room_id, category_id, service_domain_id, title, description, urgent_flag,
         location_snapshot, origin_type)
      values
        (${loan.requester_id}, ${location.room_id}, ${location.category_id},
         'd0000000-0000-4000-8000-000000000001',
         ${`Kerusakan alat pinjaman ${location.asset_code}`},
         ${`Aset ${location.asset_name} (${location.asset_code}) dikembalikan dalam kondisi rusak. ${asset.notes ?? "Perlu pemeriksaan teknis."}`},
         false,
         ${tx.json({ building: { code: location.building_code, name: location.building_name }, room: { code: location.room_code, name: location.room_name }, facility: null } as never)},
         'LOAN')
      returning id, ticket_number
    `;
    const issueTicket = ticketRows[0];
    issueTickets.push(issueTicket);
    await tx`
      insert into app.ticket_status_histories (ticket_id, changed_by, from_status, to_status, reason, request_id)
      values (${issueTicket.id}, ${actor.id}, null, 'SUBMITTED', 'Dibuat otomatis dari pengembalian alat rusak', ${requestId})
    `;
    await tx`
      insert into app.loan_issue_tickets (loan_event_id, ticket_id, asset_id)
      values (${eventId}, ${issueTicket.id}, ${asset.asset_id})
    `;
    await notifyTicketStakeholders(tx, {
      actorId: actor.id,
      ticketId: issueTicket.id,
      eventKey: `TICKET:LOAN_ISSUE:${issueTicket.id}`,
      title: `Laporan otomatis ${issueTicket.ticket_number}`,
      body: `Alat pinjaman ${location.asset_code} dikembalikan dalam kondisi rusak.`,
      includeCoordinators: true,
    });
  }
  await audit(tx, actor, loan.id, "LOAN_RETURNED", { damaged_asset_count: damaged.length, issue_ticket_ids: issueTickets.map((ticket) => ticket.id) }, requestId);
  await notifyRequester(
    tx,
    loan,
    next,
    damaged.length ? "Pengembalian selesai dengan temuan" : "Pengembalian selesai",
    damaged.length ? `Ada ${damaged.length} aset rusak dan laporan tindak lanjut telah dibuat.` : "Seluruh aset telah diterima Admin.",
  );
  return { id: loan.id, status: next, version: loan.version + 1, issue_tickets: issueTickets };
}

export async function createEquipmentType(
  tx: TransactionSql,
  actor: Actor,
  input: CreateEquipmentTypeInput,
  requestId: string,
) {
  const rows = await tx<Array<{ id: string }>>`
    insert into app.equipment_types (ticket_category_id, code, name, description, max_loan_days)
    values (${input.ticket_category_id}, ${input.code.toUpperCase()}, ${input.name}, ${input.description ?? null}, ${input.max_loan_days})
    returning id
  `;
  await audit(tx, actor, rows[0].id, "EQUIPMENT_TYPE_CREATED", { code: input.code.toUpperCase() }, requestId, "equipment_type");
  return rows[0];
}

export async function createEquipmentAsset(
  tx: TransactionSql,
  actor: Actor,
  input: CreateEquipmentAssetInput,
  requestId: string,
) {
  const rows = await tx<Array<{ id: string }>>`
    insert into app.equipment_assets (equipment_type_id, home_room_id, asset_code, name, condition)
    values (${input.equipment_type_id}, ${input.home_room_id}, ${input.asset_code.toUpperCase()}, ${input.name}, ${input.condition})
    returning id
  `;
  await audit(tx, actor, rows[0].id, "EQUIPMENT_ASSET_CREATED", { asset_code: input.asset_code.toUpperCase() }, requestId, "equipment_asset");
  return rows[0];
}

export async function setEquipmentTypeActive(
  tx: TransactionSql,
  actor: Actor,
  typeId: string,
  input: { is_active: boolean; reason: string },
  requestId: string,
) {
  const rows = await tx<Array<{ id: string; is_active: boolean }>>`
    update app.equipment_types set is_active = ${input.is_active} where id = ${typeId}
    returning id, is_active
  `;
  if (!rows[0]) throw new ApiError(404, "EQUIPMENT_TYPE_NOT_FOUND", "Jenis alat tidak ditemukan.");
  await audit(tx, actor, typeId, "EQUIPMENT_TYPE_UPDATED", { is_active: input.is_active, reason: input.reason }, requestId, "equipment_type");
  return rows[0];
}

const assetTransitions = {
  MARK_AVAILABLE: { from: ["MAINTENANCE"], to: "AVAILABLE" },
  SEND_TO_MAINTENANCE: { from: ["AVAILABLE"], to: "MAINTENANCE" },
  RETIRE: { from: ["AVAILABLE", "MAINTENANCE"], to: "RETIRED" },
} as const;

/**
 * Moves an asset in or out of service. Reserved and loaned assets belong to a
 * loan and change only through it; a repaired asset returns with its checked condition.
 */
export async function changeEquipmentAssetStatus(
  tx: TransactionSql,
  actor: Actor,
  assetId: string,
  input: ChangeEquipmentAssetStatusInput,
  requestId: string,
) {
  const rows = await tx<Array<{ id: string; status: string; condition: string }>>`
    select id, status, condition from app.equipment_assets where id = ${assetId} for update
  `;
  const asset = rows[0];
  if (!asset) throw new ApiError(404, "ASSET_NOT_FOUND", "Aset tidak ditemukan.");
  if (asset.status === "RESERVED" || asset.status === "ON_LOAN") {
    throw new ApiError(409, "ASSET_IN_USE", "Aset sedang dialokasikan untuk peminjaman. Selesaikan atau batalkan peminjamannya terlebih dahulu.");
  }
  const transition = assetTransitions[input.action];
  if (!(transition.from as readonly string[]).includes(asset.status)) {
    throw new ApiError(409, "INVALID_ASSET_STATE", "Status aset sudah berubah. Muat ulang halaman lalu coba kembali.");
  }
  const condition = input.action === "MARK_AVAILABLE" ? input.condition : asset.condition;
  await tx`
    update app.equipment_assets
    set status = ${transition.to}, condition = ${condition}, is_active = ${transition.to !== "RETIRED"}
    where id = ${asset.id}
  `;
  await audit(tx, actor, asset.id, "EQUIPMENT_ASSET_STATUS_CHANGED", {
    from: asset.status, to: transition.to, condition, reason: input.reason,
  }, requestId, "equipment_asset");
  return { id: asset.id, status: transition.to, condition };
}
