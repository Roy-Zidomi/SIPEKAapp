import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import postgres, { type Sql, type TransactionSql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Actor } from "@/lib/auth/actor";
import { campusDayAndMinutes } from "@/lib/format/datetime";
import { ApiError } from "@/lib/http/api-error";
import { pageFromParam } from "@/lib/http/pagination";
import { listActivity } from "@/modules/audit/queries";
import {
  createBookableResource, createBooking, createResourceBlackout, decideBooking, deleteResourceBlackout,
  updateBookableResourcePolicy,
} from "@/modules/bookings/commands";
import { resourceAdminDetail } from "@/modules/bookings/queries";
import { exportDatasets, type ExportDataset } from "@/modules/exports/catalog";
import { csvCell } from "@/modules/exports/csv";
import { loadExport } from "@/modules/exports/datasets";
import { parseExportPeriod } from "@/modules/exports/period";
import { cancelLoan, createLoanRequest, decideLoan } from "@/modules/loans/commands";
import { createTicket, markDuplicate } from "@/modules/tickets/commands";

const run = process.env.RUN_DB_INTEGRATION === "1";
const suite = run ? describe : describe.skip;

const tultBuildingId = "10000000-0000-4000-8000-000000000003";
const projectorTypeId = "85000000-0000-4000-8000-000000000001";

const weekdays = [1, 2, 3, 4, 5].map((day) => ({ day_of_week: day, opens_at: "08:00", closes_at: "16:00" }));

// Same entry points as the Route Handlers, inside transactions that run as
// fixflow_runtime, so every RLS policy and trigger applies.
suite("Admin operations through the runtime role", () => {
  let sql: Sql;
  let supabase: SupabaseClient;
  const authUsers: User[] = [];
  const actors = {} as Record<"reporter" | "coordinator" | "admin", Actor>;
  let roomId = "";
  let roomName = "";
  let resourceId = "";
  let featureId = "";
  let assetId = "";

  async function actorTransaction<T>(actor: Actor, callback: (tx: TransactionSql) => Promise<T>) {
    return sql.begin(async (tx) => {
      await tx`set local role fixflow_runtime`;
      await tx`select set_config('app.actor_id', ${actor.id}, true)`;
      return callback(tx);
    });
  }

  async function revision() {
    return (await actorTransaction(actors.admin, (tx) => resourceAdminDetail(tx, resourceId))).resource.revision;
  }

  async function policy(overrides: Record<string, unknown> = {}) {
    return {
      expected_revision: await revision(),
      name: "Ruang Integrasi Admin",
      resource_type: "ROOM" as const,
      description: null,
      capacity: 12,
      min_duration_minutes: 30,
      max_duration_minutes: 240,
      lead_time_minutes: 60,
      cancellation_cutoff_minutes: 120,
      check_in_before_minutes: 30,
      check_in_after_minutes: 15,
      feature_ids: [] as string[],
      hours: weekdays,
      reason: "Penyesuaian aturan integrasi",
      ...overrides,
    };
  }

  async function slotAvailable(startsAt: string, endsAt: string) {
    const rows = await actorTransaction(actors.reporter, (tx) => tx<Array<{ available: boolean }>>`
      select app.booking_slot_available(${resourceId}, ${startsAt}::timestamptz, ${endsAt}::timestamptz) as available
    `);
    return rows[0].available;
  }

  async function errorOf(promise: Promise<unknown>) {
    const caught = await promise.then(() => undefined, (error: unknown) => error);
    expect(caught).toBeInstanceOf(ApiError);
    return caught as ApiError;
  }

  beforeAll(async () => {
    sql = postgres(process.env.DATABASE_URL!, { max: 5, prepare: false });
    supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const runId = crypto.randomUUID().slice(0, 8);
    for (const [name, role] of [["reporter", "REPORTER"], ["coordinator", "COORDINATOR"], ["admin", "ADMIN"]] as const) {
      const email = `ops-${name}.${runId}@example.test`;
      const { data, error } = await supabase.auth.admin.createUser({ email, password: `Local-${runId}-aA1!`, email_confirm: true });
      if (error || !data.user) throw error ?? new Error("Auth fixture failed");
      authUsers.push(data.user);
      await sql`
        insert into app.users (id, role_id, display_name, email, is_active, must_change_password)
        select ${data.user.id}, id, ${`ops ${name}`}, ${email}, true, false from app.roles where code = ${role}
      `;
      actors[name] = { id: data.user.id, displayName: `ops ${name}`, email, role, mustChangePassword: false };
    }
    await sql`
      insert into app.service_settings (id, unit_name, timezone, updated_by)
      values (1, 'Integration Test', 'Asia/Jakarta', ${actors.admin.id})
      on conflict (id) do nothing
    `;
    // A room of its own, so these tests never compete with seeded resources or other suites.
    const rooms = await sql<Array<{ id: string; name: string }>>`
      insert into app.rooms (building_id, code, name)
      values (${tultBuildingId}, ${`OPS-${runId}`.toUpperCase()}, ${`Ruang Integrasi ${runId}`})
      returning id, name
    `;
    roomId = rooms[0].id;
    roomName = rooms[0].name;
    const assets = await sql<Array<{ id: string }>>`
      insert into app.equipment_assets (equipment_type_id, home_room_id, asset_code, name, condition)
      values (${projectorTypeId}, ${roomId}, ${`PRJ-OPS-${runId}`.toUpperCase()}, 'Proyektor Integrasi Admin', 'GOOD')
      returning id
    `;
    assetId = assets[0].id;
    const features = await sql<Array<{ id: string }>>`select id from app.resource_features where is_active order by code limit 1`;
    featureId = features[0].id;
    const created = await actorTransaction(actors.admin, (tx) => createBookableResource(tx, actors.admin, {
      room_id: roomId,
      code: `BOOK-OPS-${runId}`,
      name: "Ruang Integrasi Admin",
      resource_type: "ROOM",
      capacity: 20,
      min_duration_minutes: 30,
      max_duration_minutes: 240,
      lead_time_minutes: 60,
      feature_ids: [],
    }, crypto.randomUUID()));
    resourceId = created.id;
  }, 30_000);

  afterAll(async () => {
    if (sql) {
      // Keep the fixture room out of the booking catalog and the active-user lists other suites count.
      await sql`update app.bookable_resources set is_active = false where id = ${resourceId}`.catch(() => undefined);
      await sql`update app.equipment_assets set status = 'RETIRED', is_active = false where id = ${assetId}`.catch(() => undefined);
      await sql`update app.rooms set is_active = false where id = ${roomId}`.catch(() => undefined);
      for (const user of authUsers) {
        await sql`update app.users set is_active = false where id = ${user.id}`.catch(() => undefined);
      }
      await sql.end({ timeout: 5 });
    }
  });

  it("Admin mengubah aturan, jam operasional, dan fitur ruang; revisi lama ditolak dan perubahan tercatat", async () => {
    const stale = await revision();
    const input = await policy({ capacity: 12, feature_ids: [featureId] });
    const result = await actorTransaction(actors.admin, (tx) => updateBookableResourcePolicy(tx, actors.admin, resourceId, input, crypto.randomUUID()));
    expect(result.revision).not.toBe(stale);

    const detail = await actorTransaction(actors.admin, (tx) => resourceAdminDetail(tx, resourceId));
    expect(detail.resource.capacity).toBe(12);
    expect(detail.features.find((feature) => feature.id === featureId)?.selected).toBe(true);
    expect(detail.hours.find((day) => day.day_of_week === 1)).toEqual({ day_of_week: 1, opens_at: "08:00", closes_at: "16:00", is_active: true });
    expect(detail.hours.find((day) => day.day_of_week === 6)?.is_active).toBe(false);

    // Saturday was open by default and is now closed; Monday follows the new hours.
    expect(await slotAvailable("2037-01-17T09:00:00+07:00", "2037-01-17T10:00:00+07:00")).toBe(false);
    expect(await slotAvailable("2037-01-05T08:00:00+07:00", "2037-01-05T10:00:00+07:00")).toBe(true);
    expect(await slotAvailable("2037-01-05T15:00:00+07:00", "2037-01-05T17:00:00+07:00")).toBe(false);

    const conflict = await errorOf(actorTransaction(actors.admin, (tx) => updateBookableResourcePolicy(tx, actors.admin, resourceId, {
      ...input, expected_revision: stale, capacity: 30,
    }, crypto.randomUUID())));
    expect(conflict.code).toBe("VERSION_CONFLICT");

    const audit = await sql<Array<{ safe_changes: { before: Record<string, unknown>; after: Record<string, unknown>; reason: string } }>>`
      select safe_changes from app.activity_logs
      where action = 'BOOKABLE_RESOURCE_POLICY_UPDATED' and resource_id = ${resourceId}
    `;
    expect(audit).toHaveLength(1);
    expect(audit[0].safe_changes.before.capacity).toBe(20);
    expect(audit[0].safe_changes.after.capacity).toBe(12);
    expect(audit[0].safe_changes.reason).toBe("Penyesuaian aturan integrasi");

    // Removing the feature again takes it off the room.
    await actorTransaction(actors.admin, async (tx) => updateBookableResourcePolicy(tx, actors.admin, resourceId, await policy(), crypto.randomUUID()));
    const after = await actorTransaction(actors.admin, (tx) => resourceAdminDetail(tx, resourceId));
    expect(after.features.find((feature) => feature.id === featureId)?.selected).toBe(false);
  });

  it("aturan ruang hanya dapat diubah Admin", async () => {
    const input = await policy({ capacity: 99 });
    await expect(actorTransaction(actors.coordinator, (tx) => updateBookableResourcePolicy(tx, actors.coordinator, resourceId, input, crypto.randomUUID())))
      .rejects.toBeDefined();
    const rows = await sql<Array<{ capacity: number }>>`select capacity from app.bookable_resources where id = ${resourceId}`;
    expect(rows[0].capacity).toBe(12);
  });

  it("penutupan yang bentrok ditolak kecuali Admin meminta pembatalan, lalu pemohon diberi tahu", async () => {
    const approved = await actorTransaction(actors.reporter, (tx) => createBooking(tx, actors.reporter, {
      resource_id: resourceId, purpose: "Rapat himpunan integrasi", participant_count: 8,
      starts_at: "2037-01-12T09:00:00+07:00", ends_at: "2037-01-12T11:00:00+07:00",
    }, crypto.randomUUID()));
    await actorTransaction(actors.admin, (tx) => decideBooking(tx, actors.admin, approved.id, { decision: "APPROVE", expected_version: approved.version }, crypto.randomUUID()));
    const waiting = await actorTransaction(actors.reporter, (tx) => createBooking(tx, actors.reporter, {
      resource_id: resourceId, purpose: "Latihan presentasi integrasi", participant_count: 4,
      starts_at: "2037-01-12T13:00:00+07:00", ends_at: "2037-01-12T15:00:00+07:00",
    }, crypto.randomUUID()));
    const closure = {
      starts_at: "2037-01-12T08:00:00+07:00", ends_at: "2037-01-12T16:00:00+07:00",
      reason: "Dipakai ujian akhir semester", resolve_conflicts: false,
    };

    const refused = await errorOf(actorTransaction(actors.admin, (tx) => createResourceBlackout(tx, actors.admin, resourceId, closure, crypto.randomUUID())));
    expect(refused.code).toBe("BLACKOUT_CONFLICT");
    expect(refused.message).toContain("1 booking yang sudah disetujui dan 1 permintaan yang menunggu persetujuan");
    const untouched = await sql`select id from app.resource_blackouts where resource_id = ${resourceId}`;
    expect(untouched).toHaveLength(0);

    const created = await actorTransaction(actors.admin, (tx) => createResourceBlackout(tx, actors.admin, resourceId, { ...closure, resolve_conflicts: true }, crypto.randomUUID()));
    expect(created).toEqual(expect.objectContaining({ cancelled: 1, rejected: 1, reason: "Dipakai ujian akhir semester" }));

    const bookings = await sql<Array<{ id: string; status: string; cancellation_reason: string | null; decision_reason: string | null }>>`
      select id, status, cancellation_reason, decision_reason from app.bookings where id in ${sql([approved.id, waiting.id])}
    `;
    expect(bookings.find((booking) => booking.id === approved.id)).toEqual(expect.objectContaining({
      status: "CANCELLED", cancellation_reason: "Ruang ditutup: Dipakai ujian akhir semester",
    }));
    expect(bookings.find((booking) => booking.id === waiting.id)).toEqual(expect.objectContaining({
      status: "REJECTED", decision_reason: "Ruang ditutup: Dipakai ujian akhir semester",
    }));
    const notices = await sql<Array<{ resource_id: string }>>`
      select resource_id from app.notifications
      where recipient_id = ${actors.reporter.id} and type = 'BOOKING_DECISION' and resource_id in ${sql([approved.id, waiting.id])}
        and body like '%Ruang ditutup: Dipakai ujian akhir semester%'
    `;
    expect(notices.map((notice) => notice.resource_id).sort()).toEqual([approved.id, waiting.id].sort());
    const audit = await sql<Array<{ safe_changes: { cancelled_booking_ids: string[]; rejected_booking_ids: string[] } }>>`
      select safe_changes from app.activity_logs where action = 'RESOURCE_BLACKOUT_CREATED' and resource_id = ${resourceId}
    `;
    expect(audit[0].safe_changes.cancelled_booking_ids).toEqual([approved.id]);
    expect(audit[0].safe_changes.rejected_booking_ids).toEqual([waiting.id]);

    // The closure blocks new requests and shows on the requester's week schedule with its reason.
    expect(await slotAvailable("2037-01-12T09:00:00+07:00", "2037-01-12T10:00:00+07:00")).toBe(false);
    const blocked = await errorOf(actorTransaction(actors.reporter, (tx) => createBooking(tx, actors.reporter, {
      resource_id: resourceId, purpose: "Mencoba saat ruang ditutup", participant_count: 2,
      starts_at: "2037-01-12T09:00:00+07:00", ends_at: "2037-01-12T10:00:00+07:00",
    }, crypto.randomUUID())));
    expect(blocked.code).toBe("BOOKING_CONFLICT");
    const schedule = await actorTransaction(actors.reporter, (tx) => tx<Array<{ kind: string; note: string | null }>>`
      select kind, note from app.resource_schedule(${resourceId}, '2037-01-12T00:00:00+07:00'::timestamptz, '2037-01-13T00:00:00+07:00'::timestamptz)
    `);
    expect(schedule).toContainEqual({ kind: "BLACKOUT", note: "Dipakai ujian akhir semester" });

    // Removing the closure reopens the room; the cancelled bookings stay cancelled.
    await actorTransaction(actors.admin, (tx) => deleteResourceBlackout(tx, actors.admin, resourceId, created.id, crypto.randomUUID()));
    expect(await slotAvailable("2037-01-12T09:00:00+07:00", "2037-01-12T10:00:00+07:00")).toBe(true);
    const deleted = await sql`select id from app.activity_logs where action = 'RESOURCE_BLACKOUT_DELETED' and resource_id = ${resourceId}`;
    expect(deleted).toHaveLength(1);
    const stillCancelled = await sql<Array<{ status: string }>>`select status from app.bookings where id = ${approved.id}`;
    expect(stillCancelled[0].status).toBe("CANCELLED");
  });

  it("penutupan menolak rentang yang sedang dipakai, waktu yang sudah lewat, dan penghapusan setelah berakhir", async () => {
    // Inserted as the owner: check-in is only possible inside its window, which a test cannot wait for.
    const inUse = await sql<Array<{ id: string }>>`
      insert into app.bookings (resource_id, requester_id, purpose, participant_count, starts_at, ends_at,
        status, decided_by, decided_at, checked_in_at)
      values (${resourceId}, ${actors.reporter.id}, 'Sedang dipakai integrasi', 3,
        '2037-01-19T10:00:00+07:00', '2037-01-19T11:00:00+07:00', 'CHECKED_IN', ${actors.admin.id}, clock_timestamp(), clock_timestamp())
      returning id
    `;
    const busy = await errorOf(actorTransaction(actors.admin, (tx) => createResourceBlackout(tx, actors.admin, resourceId, {
      starts_at: "2037-01-19T09:00:00+07:00", ends_at: "2037-01-19T12:00:00+07:00", reason: "Perbaikan AC", resolve_conflicts: true,
    }, crypto.randomUUID())));
    expect(busy.code).toBe("BLACKOUT_ROOM_IN_USE");
    await sql`update app.bookings set status = 'COMPLETED', completed_at = clock_timestamp(), version = version + 1 where id = ${inUse[0].id}`;

    const now = new Date();
    const past = await errorOf(actorTransaction(actors.admin, (tx) => createResourceBlackout(tx, actors.admin, resourceId, {
      starts_at: new Date(now.getTime() - 3_600_000).toISOString(),
      ends_at: new Date(now.getTime() + 3_600_000).toISOString(),
      reason: "Perbaikan lampu",
      resolve_conflicts: false,
    }, crypto.randomUUID())));
    expect(past.code).toBe("BLACKOUT_IN_PAST");

    const soon = await actorTransaction(actors.admin, (tx) => createResourceBlackout(tx, actors.admin, resourceId, {
      starts_at: new Date(now.getTime() + 3_600_000).toISOString(),
      ends_at: new Date(now.getTime() + 7_200_000).toISOString(),
      reason: "Pembersihan karpet",
      resolve_conflicts: false,
    }, crypto.randomUUID()));
    const ended = await errorOf(actorTransaction(actors.admin, (tx) => deleteResourceBlackout(
      tx, actors.admin, resourceId, soon.id, crypto.randomUUID(), new Date(now.getTime() + 3 * 3_600_000),
    )));
    expect(ended.code).toBe("BLACKOUT_ENDED");
    const missing = await errorOf(actorTransaction(actors.admin, (tx) => deleteResourceBlackout(tx, actors.admin, resourceId, crypto.randomUUID(), crypto.randomUUID())));
    expect(missing.code).toBe("BLACKOUT_NOT_FOUND");

    const detail = await actorTransaction(actors.admin, (tx) => resourceAdminDetail(tx, resourceId, new Date(now.getTime() + 3 * 3_600_000)));
    expect(detail.blackouts).toHaveLength(0);
    expect(detail.pastBlackouts.map((blackout) => blackout.id)).toContain(soon.id);
    await actorTransaction(actors.admin, (tx) => deleteResourceBlackout(tx, actors.admin, resourceId, soon.id, crypto.randomUUID()));
  });

  it("persetujuan menolak permintaan yang melebihi kapasitas setelah kapasitas diturunkan", async () => {
    const booking = await actorTransaction(actors.reporter, (tx) => createBooking(tx, actors.reporter, {
      resource_id: resourceId, purpose: "Kelas tambahan integrasi", participant_count: 10,
      starts_at: "2037-01-26T09:00:00+07:00", ends_at: "2037-01-26T11:00:00+07:00",
    }, crypto.randomUUID()));
    await actorTransaction(actors.admin, async (tx) => updateBookableResourcePolicy(tx, actors.admin, resourceId, await policy({ capacity: 5 }), crypto.randomUUID()));

    const refused = await errorOf(actorTransaction(actors.admin, (tx) => decideBooking(tx, actors.admin, booking.id, { decision: "APPROVE", expected_version: booking.version }, crypto.randomUUID())));
    expect(refused.code).toBe("CAPACITY_EXCEEDED");
    expect(refused.message).toContain("Jumlah peserta (10) melebihi kapasitas ruang saat ini (5)");

    const rejected = await actorTransaction(actors.admin, (tx) => decideBooking(tx, actors.admin, booking.id, {
      decision: "REJECT", expected_version: booking.version, reason: "Kapasitas ruang dikurangi",
    }, crypto.randomUUID()));
    expect(rejected.status).toBe("REJECTED");
  });

  it("log aktivitas hanya terbaca Admin dan dapat difilter per kategori, tanggal, dan pelaku", async () => {
    const page = pageFromParam(undefined, 50);
    const today = campusDayAndMinutes(new Date()).day;
    const requestId = crypto.randomUUID();
    await sql`
      insert into app.activity_logs (actor_id, action, resource_type, resource_id, safe_changes, request_id)
      values (null, 'HOUSEKEEPING_JOB', 'AUTOMATION', 'housekeeping', '{"status": "SUCCEEDED"}'::jsonb, ${requestId})
    `;

    // The run's own email: fixtures of earlier runs share the display name.
    const bookings = await actorTransaction(actors.admin, (tx) => listActivity(tx, { category: "bookings", q: actors.admin.email }, page));
    const actionsOnRoom = bookings.items.filter((entry) => entry.resource_id === resourceId).map((entry) => entry.action);
    expect(actionsOnRoom).toEqual(expect.arrayContaining([
      "BOOKABLE_RESOURCE_CREATED", "BOOKABLE_RESOURCE_POLICY_UPDATED", "RESOURCE_BLACKOUT_CREATED", "RESOURCE_BLACKOUT_DELETED",
    ]));
    expect(bookings.items.every((entry) => entry.actor_name === "ops admin" && entry.actor_role === "ADMIN")).toBe(true);
    expect(bookings.items.some((entry) => entry.action.startsWith("TICKET_"))).toBe(false);
    // Newest first.
    const times = bookings.items.map((entry) => entry.created_at.getTime());
    expect([...times].sort((a, b) => b - a)).toEqual(times);

    const system = await actorTransaction(actors.admin, (tx) => listActivity(tx, { category: "automation", q: "sist" }, page));
    expect(system.items.find((entry) => entry.request_id === requestId)).toEqual(expect.objectContaining({ actor_name: null, actor_role: null }));

    const todays = await actorTransaction(actors.admin, (tx) => listActivity(tx, { from: today, to: today, q: actors.admin.email }, page));
    expect(todays.total).toBeGreaterThanOrEqual(actionsOnRoom.length);
    const future = await actorTransaction(actors.admin, (tx) => listActivity(tx, { from: "2099-01-01", q: actors.admin.email }, page));
    expect(future.total).toBe(0);

    const coordinatorView = await actorTransaction(actors.coordinator, (tx) => listActivity(tx, {}, page));
    expect(coordinatorView.total).toBe(0);
    expect(coordinatorView.items).toHaveLength(0);
  });

  it("ekspor CSV memuat data sesuai rentang dan hak baca peran, satu kolom per judul", async () => {
    const at = (dataset: ExportDataset, column: string) => (exportDatasets[dataset].columns as readonly string[]).indexOf(column);
    const period = (from: string, to: string) => parseExportPeriod(new URLSearchParams({ from, to }));
    const today = campusDayAndMinutes(new Date()).day;

    // Tickets: for Coordinators, with location and reporter but without the description.
    const ticket = await actorTransaction(actors.reporter, (tx) => createTicket(tx, actors.reporter, {
      room_id: roomId, title: "Proyektor ruang integrasi mati", description: "Uraian yang tidak ikut diekspor ke CSV.",
      urgent_flag: false, attachment_ids: [],
    }, crypto.randomUUID()));
    // A second report of the same projector, closed as its duplicate (PRD FR-022).
    const repeat = await actorTransaction(actors.reporter, (tx) => createTicket(tx, actors.reporter, {
      room_id: roomId, title: "Proyektor ruang integrasi masih mati", description: "Laporan kedua untuk proyektor yang sama.",
      urgent_flag: false, attachment_ids: [],
    }, crypto.randomUUID()));
    await actorTransaction(actors.coordinator, (tx) => markDuplicate(tx, actors.coordinator, repeat.id, {
      duplicate_of_ticket_number: ticket.ticket_number, reason: "Proyektor dan ruangan yang sama", expected_version: repeat.version,
    }, crypto.randomUUID()));
    const tickets = await actorTransaction(actors.coordinator, (tx) => loadExport(tx, "tickets", period(today, today)));
    const ticketRow = tickets.rows.find((row) => row[at("tickets", "Nomor laporan")] === ticket.ticket_number);
    expect(ticketRow?.[at("tickets", "Judul")]).toBe("Proyektor ruang integrasi mati");
    expect(ticketRow?.[at("tickets", "Status")]).toBe("Dikirim");
    expect(ticketRow?.[at("tickets", "Ruangan")]).toBe(roomName);
    expect(ticketRow?.[at("tickets", "Pelapor")]).toBe("ops reporter");
    expect(ticketRow?.[at("tickets", "Duplikat dari")]).toBeNull();
    expect(ticketRow?.[at("tickets", "Jumlah duplikat")]).toBe(1);
    const repeatRow = tickets.rows.find((row) => row[at("tickets", "Nomor laporan")] === repeat.ticket_number);
    expect(repeatRow?.[at("tickets", "Status")]).toBe("Ditolak");
    expect(repeatRow?.[at("tickets", "Duplikat dari")]).toBe(ticket.ticket_number);
    expect(repeatRow?.[at("tickets", "Jumlah duplikat")]).toBe(0);
    expect(JSON.stringify(tickets.rows)).not.toContain("Uraian yang tidak ikut diekspor");
    // Admins do not read reports, whatever the export asks for.
    const adminTickets = await actorTransaction(actors.admin, (tx) => loadExport(tx, "tickets", period(today, today)));
    expect(adminTickets.rows.some((row) => row[at("tickets", "Nomor laporan")] === ticket.ticket_number)).toBe(false);

    // Bookings: the period follows the start of use; earlier tests left this room's January 2037 history.
    const [{ code }] = await sql<Array<{ code: string }>>`select code from app.bookable_resources where id = ${resourceId}`;
    const bookings = await actorTransaction(actors.admin, (tx) => loadExport(tx, "bookings", period("2037-01-01", "2037-01-31")));
    const roomBookings = bookings.rows.filter((row) => row[at("bookings", "Kode ruang")] === code);
    const cancelled = roomBookings.find((row) => row[at("bookings", "Tujuan")] === "Rapat himpunan integrasi");
    expect(cancelled?.[at("bookings", "Status")]).toBe("Dibatalkan");
    expect(cancelled?.[at("bookings", "Durasi (menit)")]).toBe(120);
    expect(cancelled?.[at("bookings", "Dibatalkan oleh")]).toBe("ops admin");
    expect(cancelled?.[at("bookings", "Alasan pembatalan")]).toBe("Ruang ditutup: Dipakai ujian akhir semester");
    expect(csvCell(cancelled?.[at("bookings", "Mulai")], ";")).toBe("2037-01-12 09:00");
    expect(roomBookings.map((row) => row[at("bookings", "Tujuan")])).toEqual(expect.arrayContaining([
      "Latihan presentasi integrasi", "Kelas tambahan integrasi",
    ]));
    const starts = bookings.rows.map((row) => (row[at("bookings", "Mulai")] as Date).getTime());
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    const outside = await actorTransaction(actors.admin, (tx) => loadExport(tx, "bookings", period("2037-02-01", "2037-02-28")));
    expect(outside.rows.some((row) => row[at("bookings", "Kode ruang")] === code)).toBe(false);

    // Loans: requested types, allocated assets and the decision.
    const loan = await actorTransaction(actors.reporter, (tx) => createLoanRequest(tx, actors.reporter, {
      purpose: "Presentasi ekspor integrasi", needed_from: "2037-02-02T09:00:00+07:00", due_at: "2037-02-02T15:00:00+07:00",
      items: [{ equipment_type_id: projectorTypeId, quantity: 1 }],
    }, crypto.randomUUID()));
    const approved = await actorTransaction(actors.admin, (tx) => decideLoan(tx, actors.admin, loan.id, {
      decision: "APPROVE", expected_version: loan.version, asset_ids: [assetId],
    }, crypto.randomUUID()));
    const [asset] = await sql<Array<{ asset_code: string }>>`select asset_code from app.equipment_assets where id = ${assetId}`;
    const loans = await actorTransaction(actors.admin, (tx) => loadExport(tx, "loans", period("2037-02-01", "2037-02-28")));
    const loanRow = loans.rows.find((row) => row[at("loans", "ID peminjaman")] === loan.id);
    expect(loanRow?.[at("loans", "Alat diminta")]).toBe("Proyektor Portabel x1");
    expect(loanRow?.[at("loans", "Aset dialokasikan")]).toBe(asset.asset_code);
    expect(loanRow?.[at("loans", "Status")]).toBe("Disetujui");
    expect(loanRow?.[at("loans", "Diputuskan oleh")]).toBe("ops admin");
    expect(csvCell(loanRow?.[at("loans", "Batas kembali")], ";")).toBe("2037-02-02 15:00");
    await actorTransaction(actors.admin, (tx) => cancelLoan(tx, actors.admin, loan.id, {
      expected_version: approved.version, reason: "Selesai pengujian ekspor",
    }, crypto.randomUUID()));

    // Activity: one category, oldest first, with system jobs named as such.
    const activity = await actorTransaction(actors.admin, (tx) => loadExport(tx, "activity", period(today, today), { category: "bookings" }));
    expect(activity.rows.length).toBeGreaterThan(0);
    expect(activity.rows.every((row) => row[at("activity", "Kategori")] === "Booking ruang")).toBe(true);
    expect(activity.rows.filter((row) => row[at("activity", "ID objek")] === resourceId).map((row) => row[at("activity", "Kode aksi")]))
      .toEqual(expect.arrayContaining(["BOOKABLE_RESOURCE_CREATED", "RESOURCE_BLACKOUT_CREATED", "RESOURCE_BLACKOUT_DELETED"]));
    const times = activity.rows.map((row) => (row[at("activity", "Waktu")] as Date).getTime());
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    const jobs = await actorTransaction(actors.admin, (tx) => loadExport(tx, "activity", period(today, today), { category: "automation" }));
    expect(jobs.rows.find((row) => row[at("activity", "Kode aksi")] === "HOUSEKEEPING_JOB")?.slice(1, 3)).toEqual(["Sistem", "Proses otomatis"]);
    const coordinatorActivity = await actorTransaction(actors.coordinator, (tx) => loadExport(tx, "activity", period(today, today)));
    expect(coordinatorActivity.rows).toHaveLength(0);

    for (const table of [tickets, bookings, loans, activity, jobs]) {
      expect(table.rows.every((row) => row.length === table.header.length)).toBe(true);
    }
  });
});
