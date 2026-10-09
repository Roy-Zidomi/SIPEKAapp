import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import postgres, { type Sql, type TransactionSql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Actor } from "@/lib/auth/actor";
import { cancelBooking, createBooking, decideBooking } from "@/modules/bookings/commands";
import { checkoutLoan, createLoanRequest, decideLoan, returnLoan } from "@/modules/loans/commands";
import { failUndeliverablePushes } from "@/modules/notifications/push-service";
import { createReadinessCheck } from "@/modules/readiness/commands";

const run = process.env.RUN_DB_INTEGRATION === "1";
const suite = run ? describe : describe.skip;

const projectorTypeId = "85000000-0000-4000-8000-000000000001";
const tultRoomId = "20000000-0000-4000-8000-000000000004";
const tultBuildingId = "10000000-0000-4000-8000-000000000003";
const gkuResourceId = "84000000-0000-4000-8000-000000000002";
const readinessTemplateId = "81000000-0000-4000-8000-000000000001";

// These tests call the same command functions as the Route Handlers, inside a
// transaction that runs as fixflow_runtime, so every RLS policy applies.
suite("Service workflows through the runtime role", () => {
  let sql: Sql;
  let supabase: SupabaseClient;
  const authUsers: User[] = [];
  const actors = {} as Record<"reporter" | "coordinator" | "technician" | "admin", Actor>;
  let assetId = "";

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
      ["reporter", "REPORTER"], ["coordinator", "COORDINATOR"], ["technician", "TECHNICIAN"], ["admin", "ADMIN"],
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
      select id, ${tultBuildingId} from app.technicians where user_id = ${actors.technician.id}
    `;
    const assets = await sql<Array<{ id: string }>>`
      insert into app.equipment_assets (equipment_type_id, home_room_id, asset_code, name, condition)
      values (${projectorTypeId}, ${tultRoomId}, ${`PRJ-IT-${runId}`.toUpperCase()}, 'Proyektor Integration', 'GOOD')
      returning id
    `;
    assetId = assets[0].id;
  }, 30_000);

  afterAll(async () => {
    if (sql) {
      // Keep fixtures out of the operational catalog and the active-user lists
      // that other suites count. The database refuses to deactivate the last
      // active Admin, which is expected on a freshly built database.
      await sql`update app.equipment_assets set status = 'RETIRED', is_active = false where id = ${assetId}`.catch(() => undefined);
      for (const user of authUsers) {
        await sql`update app.users set is_active = false where id = ${user.id}`.catch(() => undefined);
      }
      await sql.end({ timeout: 5 });
    }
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

  it("pengembalian alat rusak oleh Admin membuat laporan tindak lanjut", async () => {
    // Far enough ahead that a leftover ON_LOAN row never becomes a reminder candidate in other suites.
    const loan = await actorTransaction(actors.reporter, (tx) => createLoanRequest(tx, actors.reporter, {
      purpose: "Presentasi integration",
      needed_from: "2031-02-03T08:00:00+07:00",
      due_at: "2031-02-05T08:00:00+07:00",
      items: [{ equipment_type_id: projectorTypeId, quantity: 1 }],
    }, crypto.randomUUID()));
    const approved = await actorTransaction(actors.admin, (tx) => decideLoan(tx, actors.admin, loan.id, {
      decision: "APPROVE",
      expected_version: loan.version,
      asset_ids: [assetId],
    }, crypto.randomUUID()));
    const onLoan = await actorTransaction(actors.admin, (tx) => checkoutLoan(tx, actors.admin, loan.id, {
      expected_version: approved.version,
    }, crypto.randomUUID()));
    const returned = await actorTransaction(actors.admin, (tx) => returnLoan(tx, actors.admin, loan.id, {
      expected_version: onLoan.version,
      assets: [{ asset_id: assetId, condition: "DAMAGED", notes: "Lensa retak saat dikembalikan." }],
    }, crypto.randomUUID()));

    expect(returned.status).toBe("RETURNED_WITH_ISSUE");
    expect(returned.issue_ticket?.ticket_number).toBeTruthy();
    const tickets = await sql<Array<{ origin_type: string; reporter_id: string }>>`
      select origin_type, reporter_id from app.tickets where id = ${returned.issue_ticket!.id}
    `;
    expect(tickets).toEqual([{ origin_type: "LOAN", reporter_id: actors.reporter.id }]);
    const coordinatorAlerts = await sql`
      select id from app.notifications
      where resource_id = ${returned.issue_ticket!.id} and recipient_id = ${actors.coordinator.id}
    `;
    expect(coordinatorAlerts).toHaveLength(1);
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
