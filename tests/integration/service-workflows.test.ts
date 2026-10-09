import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import postgres, { type Sql, type TransactionSql } from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { Actor } from "@/lib/auth/actor";
import { createManagedUser, updateManagedUser } from "@/modules/admin/users";
import { cancelBooking, createBooking, decideBooking } from "@/modules/bookings/commands";
import { checkoutLoan, createLoanRequest, decideLoan, returnLoan } from "@/modules/loans/commands";
import { failUndeliverablePushes } from "@/modules/notifications/push-service";
import { createReadinessCheck } from "@/modules/readiness/commands";
import { assignTicket, transitionTicket, triageTicket } from "@/modules/tickets/commands";

const run = process.env.RUN_DB_INTEGRATION === "1";
const suite = run ? describe : describe.skip;

const projectorTypeId = "85000000-0000-4000-8000-000000000001";
const laptopTypeId = "85000000-0000-4000-8000-000000000002";
const tultRoomId = "20000000-0000-4000-8000-000000000004";
const gkuRoomId = "20000000-0000-4000-8000-000000000005";
const tultBuildingId = "10000000-0000-4000-8000-000000000003";
const gkuResourceId = "84000000-0000-4000-8000-000000000002";
const readinessTemplateId = "81000000-0000-4000-8000-000000000001";
const electricalCategoryId = "40000000-0000-4000-8000-000000000002";

// These tests call the same command functions as the Route Handlers, inside a
// transaction that runs as fixflow_runtime, so every RLS policy applies.
suite("Service workflows through the runtime role", () => {
  let sql: Sql;
  let supabase: SupabaseClient;
  const authUsers: User[] = [];
  const actors = {} as Record<"reporter" | "coordinator" | "technician" | "technician2" | "admin", Actor>;
  let assetIds: string[] = [];

  async function actorTransaction<T>(actor: Actor, callback: (tx: TransactionSql) => Promise<T>) {
    return sql.begin(async (tx) => {
      await tx`set local role fixflow_runtime`;
      await tx`select set_config('app.actor_id', ${actor.id}, true)`;
      return callback(tx);
    });
  }

  beforeAll(async () => {
    sql = postgres(process.env.DATABASE_URL!, { max: 5, prepare: false });
    supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const runId = crypto.randomUUID().slice(0, 8);
    for (const [name, role] of [
      ["reporter", "REPORTER"], ["coordinator", "COORDINATOR"], ["technician", "TECHNICIAN"], ["technician2", "TECHNICIAN"], ["admin", "ADMIN"],
    ] as const) {
      const email = `svc-${name}.${runId}@example.test`;
      const { data, error } = await supabase.auth.admin.createUser({ email, password: `Local-${runId}-aA1!`, email_confirm: true });
      if (error || !data.user) throw error ?? new Error("Auth fixture failed");
      authUsers.push(data.user);
      await sql`
        insert into app.users (id, role_id, display_name, email, is_active, must_change_password)
        select ${data.user.id}, id, ${name}, ${email}, true, false from app.roles where code = ${role}
      `;
      actors[name] = { id: data.user.id, displayName: name, email, role, mustChangePassword: false };
    }
    await sql`
      insert into app.service_settings (id, unit_name, timezone, updated_by)
      values (1, 'Integration Test', 'Asia/Jakarta', ${actors.admin.id})
      on conflict (id) do update set updated_by = excluded.updated_by
    `;
    await sql`
      insert into app.technician_buildings (technician_id, building_id)
      select id, ${tultBuildingId} from app.technicians where user_id in ${sql([actors.technician.id, actors.technician2.id])}
    `;
    await sql`
      insert into app.technician_ticket_categories (technician_id, ticket_category_id)
      select id, ${electricalCategoryId} from app.technicians where user_id in ${sql([actors.technician.id, actors.technician2.id])}
    `;
    const assets = await sql<Array<{ id: string }>>`
      insert into app.equipment_assets (equipment_type_id, home_room_id, asset_code, name, condition)
      values
        (${projectorTypeId}, ${tultRoomId}, ${`PRJ-IT-${runId}`.toUpperCase()}, 'Proyektor Integration', 'GOOD'),
        (${laptopTypeId}, ${gkuRoomId}, ${`LTP-IT-${runId}`.toUpperCase()}, 'Laptop Integration', 'GOOD')
      returning id
    `;
    assetIds = assets.map((asset) => asset.id);
  }, 30_000);

  afterAll(async () => {
    if (sql) {
      // Keep fixtures out of the operational catalog and the active-user lists
      // that other suites count. The database refuses to deactivate the last
      // active Admin, which is expected on a freshly built database.
      await sql`update app.equipment_assets set status = 'RETIRED', is_active = false where id in ${sql(assetIds)}`.catch(() => undefined);
      for (const user of authUsers) {
        await sql`update app.users set is_active = false where id = ${user.id}`.catch(() => undefined);
      }
      await sql.end({ timeout: 5 });
    }
    // createManagedUser opens the application pool.
    await globalThis.__fixflowDatabase?.end({ timeout: 5 });
    globalThis.__fixflowDatabase = undefined;
    vi.unstubAllEnvs();
  });

  it("booking diajukan pelapor, disetujui dan dibatalkan Admin, serta mengirim notifikasi kedua arah", async () => {
    const startsAt = new Date("2036-03-04T09:00:00+07:00");
    const endsAt = new Date("2036-03-04T11:00:00+07:00");
    const booking = await actorTransaction(actors.reporter, (tx) => createBooking(tx, actors.reporter, {
      resource_id: gkuResourceId,
      purpose: "Diskusi kelompok integration",
      participant_count: 10,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
    }, crypto.randomUUID()));
    const approved = await actorTransaction(actors.admin, (tx) => decideBooking(tx, actors.admin, booking.id, {
      decision: "APPROVE",
      expected_version: booking.version,
    }, crypto.randomUUID()));
    expect(approved.status).toBe("APPROVED");
    const cancelled = await actorTransaction(actors.admin, (tx) => cancelBooking(tx, actors.admin, booking.id, {
      expected_version: approved.version,
      reason: "Slot dikembalikan setelah pengujian",
    }, crypto.randomUUID()));
    expect(cancelled.status).toBe("CANCELLED");

    const notifications = await sql<Array<{ recipient_id: string; type: string }>>`
      select recipient_id, type from app.notifications where resource_id = ${booking.id}
    `;
    expect(notifications).toContainEqual({ recipient_id: actors.admin.id, type: "BOOKING_SUBMITTED" });
    expect(notifications.filter((item) => item.recipient_id === actors.reporter.id && item.type === "BOOKING_DECISION")).toHaveLength(2);
  });

  it("pengembalian beberapa alat rusak oleh Admin membuat satu laporan tindak lanjut per aset", async () => {
    // Far enough ahead that a leftover ON_LOAN row never becomes a reminder candidate in other suites.
    const loan = await actorTransaction(actors.reporter, (tx) => createLoanRequest(tx, actors.reporter, {
      purpose: "Presentasi integration",
      needed_from: "2031-02-03T08:00:00+07:00",
      due_at: "2031-02-05T08:00:00+07:00",
      items: [{ equipment_type_id: projectorTypeId, quantity: 1 }, { equipment_type_id: laptopTypeId, quantity: 1 }],
    }, crypto.randomUUID()));
    const approved = await actorTransaction(actors.admin, (tx) => decideLoan(tx, actors.admin, loan.id, {
      decision: "APPROVE",
      expected_version: loan.version,
      asset_ids: assetIds,
    }, crypto.randomUUID()));
    const onLoan = await actorTransaction(actors.admin, (tx) => checkoutLoan(tx, actors.admin, loan.id, {
      expected_version: approved.version,
    }, crypto.randomUUID()));
    const returned = await actorTransaction(actors.admin, (tx) => returnLoan(tx, actors.admin, loan.id, {
      expected_version: onLoan.version,
      assets: [
        { asset_id: assetIds[0], condition: "DAMAGED", notes: "Lensa retak saat dikembalikan." },
        { asset_id: assetIds[1], condition: "DAMAGED", notes: "Engsel layar patah." },
      ],
    }, crypto.randomUUID()));

    expect(returned.status).toBe("RETURNED_WITH_ISSUE");
    expect(returned.issue_tickets).toHaveLength(2);
    const ticketIds = returned.issue_tickets.map((ticket) => ticket.id);
    const tickets = await sql<Array<{ origin_type: string; reporter_id: string; room_id: string }>>`
      select origin_type, reporter_id, room_id from app.tickets where id in ${sql(ticketIds)} order by room_id
    `;
    expect(tickets).toEqual([
      { origin_type: "LOAN", reporter_id: actors.reporter.id, room_id: tultRoomId },
      { origin_type: "LOAN", reporter_id: actors.reporter.id, room_id: gkuRoomId },
    ]);
    const coordinatorAlerts = await sql`
      select id from app.notifications
      where resource_id in ${sql(ticketIds)} and recipient_id = ${actors.coordinator.id}
    `;
    expect(coordinatorAlerts).toHaveLength(2);
  });

  it("outbox push menggagalkan delivery yang tidak mungkin terkirim tanpa menyentuh yang masih dapat dicoba", async () => {
    const subscriptions = await sql<Array<{ id: string }>>`
      insert into app.push_subscriptions (user_id, endpoint, p256dh, auth_secret)
      values
        (${actors.reporter.id}, ${`https://push.example.test/revoked-${crypto.randomUUID()}`}, ${"A".repeat(65)}, ${"B".repeat(24)}),
        (${actors.reporter.id}, ${`https://push.example.test/active-${crypto.randomUUID()}`}, ${"C".repeat(65)}, ${"D".repeat(24)})
      returning id
    `;
    const [revoked, active] = subscriptions;
    const notificationIds: string[] = [];
    try {
      for (const label of ["revoked", "exhausted", "retryable"]) {
        const rows = await sql<Array<{ id: string }>>`
          insert into app.notifications
            (recipient_id, type, resource_type, resource_id, event_key, title, body, action_url)
          values
            (${actors.reporter.id}, 'LOAN_UPDATE', 'LOAN', ${crypto.randomUUID()}, ${`PUSH-TEST:${label}:${crypto.randomUUID()}`},
             'Uji outbox', 'Uji outbox push.', '/app/loans')
          returning id
        `;
        notificationIds.push(rows[0].id);
      }
      await sql`update app.push_subscriptions set revoked_at = clock_timestamp() where id = ${revoked.id}`;
      await sql`
        update app.push_deliveries set status = 'PROCESSING', attempts = 5, claimed_at = clock_timestamp() - interval '10 minutes'
        where notification_id = ${notificationIds[1]} and subscription_id = ${active.id}
      `;
      await sql`
        update app.push_deliveries set status = 'PROCESSING', attempts = 2, claimed_at = clock_timestamp() - interval '10 minutes'
        where notification_id = ${notificationIds[2]} and subscription_id = ${active.id}
      `;

      await failUndeliverablePushes(sql);

      const deliveries = await sql<Array<{ notification_id: string; subscription_id: string; status: string }>>`
        select notification_id, subscription_id, status from app.push_deliveries
        where notification_id in ${sql(notificationIds)}
      `;
      const statusOf = (notificationId: string, subscriptionId: string) =>
        deliveries.find((item) => item.notification_id === notificationId && item.subscription_id === subscriptionId)?.status;
      expect(notificationIds.map((id) => statusOf(id, revoked.id))).toEqual(["FAILED", "FAILED", "FAILED"]);
      expect(statusOf(notificationIds[0], active.id)).toBe("PENDING");
      expect(statusOf(notificationIds[1], active.id)).toBe("FAILED");
      expect(statusOf(notificationIds[2], active.id)).toBe("PROCESSING");
    } finally {
      if (notificationIds.length) await sql`delete from app.notifications where id in ${sql(notificationIds)}`;
      await sql`delete from app.push_subscriptions where id in ${sql(subscriptions.map((item) => item.id))}`;
    }
  });

  it("temuan kritis dari Teknisi membuat laporan fasilitas otomatis", async () => {
    const items = await sql<Array<{ id: string; code: string }>>`
      select id, code from app.readiness_template_items where template_id = ${readinessTemplateId} order by sort_order
    `;
    const check = await actorTransaction(actors.technician, (tx) => createReadinessCheck(tx, actors.technician, {
      room_id: tultRoomId,
      template_id: readinessTemplateId,
      results: items.map((item) => item.code === "PENERANGAN"
        ? { template_item_id: item.id, result: "FAIL" as const, notes: "Lampu utama padam." }
        : { template_item_id: item.id, result: "PASS" as const }),
    }, crypto.randomUUID()));

    expect(check.status).toBe("NOT_READY");
    expect(check.tickets).toHaveLength(1);
    const visibleToTechnician = await actorTransaction(actors.technician, (tx) => tx`
      select id from app.tickets where id = ${check.tickets[0].id}
    `);
    expect(visibleToTechnician).toHaveLength(1);

    // The checker is staff and only reporters can answer, so the request would never be resolved.
    await expect(actorTransaction(actors.coordinator, (tx) => triageTicket(tx, actors.coordinator, check.tickets[0].id, {
      action: "REQUEST_INFORMATION",
      question: "Apakah lampu cadangan juga padam?",
      expected_version: 1,
    }, crypto.randomUUID()))).rejects.toMatchObject({ code: "INFORMATION_REQUEST_UNAVAILABLE" });
  });

  it("teknisi diberi tahu saat penugasannya dialihkan dan saat laporannya dibatalkan", async () => {
    const technicians = await sql<Array<{ id: string; user_id: string }>>`
      select id, user_id from app.technicians where user_id in ${sql([actors.technician.id, actors.technician2.id])}
    `;
    const technicianOf = (userId: string) => technicians.find((item) => item.user_id === userId)!.id;
    const tickets = await sql<Array<{ id: string; version: number }>>`
      insert into app.tickets (reporter_id, room_id, category_id, title, description, priority, status, location_snapshot)
      values (${actors.reporter.id}, ${tultRoomId}, ${electricalCategoryId}, 'Lampu kelas padam',
        'Lampu utama kelas padam sejak pagi.', 'HIGH', 'TRIAGED', ${sql.json({ room: { name: "TULT" } })})
      returning id, version
    `;
    const ticket = tickets[0];

    const first = await actorTransaction(actors.coordinator, (tx) => assignTicket(tx, actors.coordinator, ticket.id, {
      handler_type: "INTERNAL", internal_technician_id: technicianOf(actors.technician.id), expected_version: ticket.version,
    }, crypto.randomUUID()));
    const second = await actorTransaction(actors.coordinator, (tx) => assignTicket(tx, actors.coordinator, ticket.id, {
      handler_type: "INTERNAL", internal_technician_id: technicianOf(actors.technician2.id),
      reason: "Teknisi pertama sedang cuti", expected_version: first.version,
    }, crypto.randomUUID()));
    const cancelled = await actorTransaction(actors.coordinator, (tx) => transitionTicket(tx, actors.coordinator, ticket.id, {
      action: "CANCEL", reason: "Laporan ganda dengan tiket lain", expected_version: second.version,
    }, crypto.randomUUID()));
    expect(cancelled.status).toBe("CANCELLED");

    const notifications = await sql<Array<{ recipient_id: string; title: string }>>`
      select recipient_id, title from app.notifications where ticket_id = ${ticket.id} and type = 'TICKET_UPDATE'
    `;
    expect(notifications).toContainEqual(expect.objectContaining({ recipient_id: actors.technician.id, title: expect.stringContaining("dialihkan") }));
    expect(notifications).toContainEqual(expect.objectContaining({ recipient_id: actors.technician2.id, title: expect.stringContaining("Dibatalkan") }));
  });

  it("ticket dan booking yang sedang berjalan tetap dapat diproses setelah master data dinonaktifkan", async () => {
    const runId = crypto.randomUUID().slice(0, 8).toUpperCase();
    const categories = await sql<Array<{ id: string }>>`
      insert into app.ticket_categories (code, name, service_domain_id)
      values (${`IT-TEMP-${runId}`}, 'Kategori sementara integration', 'd0000000-0000-4000-8000-000000000001')
      returning id
    `;
    const tickets = await sql<Array<{ id: string; version: number }>>`
      insert into app.tickets (reporter_id, room_id, category_id, title, description, priority, status, location_snapshot)
      values (${actors.reporter.id}, ${tultRoomId}, ${categories[0].id}, 'Kursi kelas patah',
        'Beberapa kursi kelas patah dan perlu diganti.', 'LOW', 'TRIAGED', ${sql.json({ room: { name: "TULT" } })})
      returning id, version
    `;
    const rooms = await sql<Array<{ id: string }>>`
      insert into app.rooms (building_id, code, name)
      values ('10000000-0000-4000-8000-000000000004', ${`GKU-IT-${runId}`}, 'Ruang sementara integration')
      returning id
    `;
    const resources = await sql<Array<{ id: string }>>`
      insert into app.bookable_resources (room_id, code, name, resource_type, capacity)
      values (${rooms[0].id}, ${`BOOK-IT-${runId}`}, 'Ruang sementara integration', 'ROOM', 20)
      returning id
    `;
    await sql`
      insert into app.resource_availability_rules (resource_id, day_of_week, opens_at, closes_at)
      select ${resources[0].id}, day_number, time '07:00', time '21:00' from generate_series(1, 6) day_number
    `;
    const bookings = await sql<Array<{ id: string; version: number }>>`
      insert into app.bookings (resource_id, requester_id, purpose, participant_count, starts_at, ends_at, status, decided_by, decided_at)
      values (${resources[0].id}, ${actors.reporter.id}, 'Rapat himpunan integration', 10,
        '2036-03-05T09:00:00+07:00', '2036-03-05T11:00:00+07:00', 'APPROVED', ${actors.admin.id}, clock_timestamp())
      returning id, version
    `;

    await sql`update app.ticket_categories set is_active = false where id = ${categories[0].id}`;
    await sql`update app.bookable_resources set is_active = false where id = ${resources[0].id}`;

    const ticket = await actorTransaction(actors.coordinator, (tx) => transitionTicket(tx, actors.coordinator, tickets[0].id, {
      action: "CANCEL", reason: "Kategori dihapus dari katalog", expected_version: tickets[0].version,
    }, crypto.randomUUID()));
    expect(ticket.status).toBe("CANCELLED");
    const booking = await actorTransaction(actors.admin, (tx) => cancelBooking(tx, actors.admin, bookings[0].id, {
      reason: "Ruang ditutup permanen", expected_version: bookings[0].version,
    }, crypto.randomUUID()));
    expect(booking.status).toBe("CANCELLED");
  });

  it("Admin tidak dapat menyetujui booking yang waktu mulainya sudah lewat", async () => {
    const pending = await sql<Array<{ id: string; version: number }>>`
      insert into app.bookings (resource_id, requester_id, purpose, participant_count, starts_at, ends_at)
      values (${gkuResourceId}, ${actors.reporter.id}, 'Booking yang terlewat', 5,
        clock_timestamp() - interval '2 days', clock_timestamp() - interval '2 days' + interval '1 hour')
      returning id, version
    `;
    await expect(actorTransaction(actors.admin, (tx) => decideBooking(tx, actors.admin, pending[0].id, {
      decision: "APPROVE", expected_version: pending[0].version,
    }, crypto.randomUUID()))).rejects.toMatchObject({ code: "BOOKING_EXPIRED" });
  });

  it("pembuatan akun yang gagal tidak meninggalkan akun Auth tanpa profil", async () => {
    // createManagedUser reads the full server configuration; the runner only provides the database and Auth values.
    const secret = "x".repeat(32);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_integration_placeholder");
    vi.stubEnv("APP_ORIGIN", "http://127.0.0.1:3000");
    vi.stubEnv("CSRF_SECRET", secret);
    vi.stubEnv("IDEMPOTENCY_HASH_SECRET", secret);
    vi.stubEnv("RATE_LIMIT_HASH_SECRET", secret);
    const email = `svc-orphan.${crypto.randomUUID().slice(0, 8)}@example.test`;

    await expect(createManagedUser(actors.admin, {
      display_name: "Teknisi Gagal",
      email,
      role: "TECHNICIAN",
      building_ids: [crypto.randomUUID()],
      ticket_category_ids: [electricalCategoryId],
    }, crypto.randomUUID())).rejects.toMatchObject({ code: "INVALID_TECHNICIAN_SCOPE" });

    const { data, error } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
    expect(error).toBeNull();
    expect(data.users.some((user) => user.email === email)).toBe(false);
  });

  it("Admin tidak dapat menonaktifkan akunnya sendiri", async () => {
    await expect(actorTransaction(actors.admin, (tx) => updateManagedUser(tx, actors.admin, actors.admin.id, {
      is_active: false, reason: "Uji penjaga akun sendiri",
    }, crypto.randomUUID()))).rejects.toMatchObject({ code: "SELF_DEACTIVATION_FORBIDDEN" });
  });

  // Runs last: it deactivates the reporter fixture.
  it("nama pengguna nonaktif tetap tampil pada daftar dan riwayat dengan penanda", async () => {
    await sql`update app.users set is_active = false where id = ${actors.reporter.id}`;
    const rows = await actorTransaction(actors.admin, (tx) => tx<Array<{ name: string }>>`
      select app.display_name(${actors.reporter.id}) as name
    `);
    expect(rows[0].name).toBe("reporter (nonaktif)");
  });
});
