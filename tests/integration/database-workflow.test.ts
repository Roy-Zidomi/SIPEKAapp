import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import postgres, { type Sql, type TransactionSql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { listLoans } from "@/modules/loans/queries";
import {
  insertLoanReminderJobRun,
  loanReminderMonitoring,
} from "@/modules/loans/reminder-monitoring";
import { enqueueLoanReminderNotifications } from "@/modules/loans/reminders";
import { createNotification } from "@/modules/notifications/service";

const run = process.env.RUN_DB_INTEGRATION === "1";
const suite = run ? describe : describe.skip;

suite("PostgreSQL workflow and RLS", () => {
  let sql: Sql;
  let supabase: SupabaseClient;
  const authUsers: User[] = [];
  const ids: Record<string, string> = {};
  let technicianId = "";
  let ticketWithAssignment = "";
  let resolvedTicket = "";
  let raceTicket = "";
  let mismatchedTicket = "";

  async function actorTransaction<T>(actorId: string, callback: (tx: TransactionSql) => Promise<T>) {
    return sql.begin(async (tx) => {
      await tx`set local role fixflow_runtime`;
      await tx`select set_config('app.actor_id', ${actorId}, true)`;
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
      ["reporterA", "REPORTER"], ["reporterB", "REPORTER"], ["coordinator", "COORDINATOR"],
      ["technician", "TECHNICIAN"], ["admin", "ADMIN"],
    ] as const) {
      const email = `${name}.${runId}@example.test`;
      const { data, error } = await supabase.auth.admin.createUser({ email, password: `Local-${runId}-aA1!`, email_confirm: true });
      if (error || !data.user) throw error ?? new Error("Auth fixture failed");
      authUsers.push(data.user); ids[name] = data.user.id;
      await sql`
        insert into app.users (id, role_id, display_name, email, is_active, must_change_password)
        select ${data.user.id}, id, ${name}, ${email}, true, false from app.roles where code = ${role}
      `;
    }
    await sql`
      insert into app.service_settings (id, unit_name, timezone, updated_by)
      values (1, 'Integration Test', 'Asia/Jakarta', ${ids.admin})
      on conflict (id) do update set updated_by = excluded.updated_by
    `;
    const tech = await sql<Array<{ id: string }>>`
      select id from app.technicians
      where user_id = ${ids.technician} and type = 'INTERNAL' and is_active
    `;
    if (!tech[0]) throw new Error("Master teknisi internal tidak dibuat otomatis");
    technicianId = tech[0].id;
    await sql`
      insert into app.technician_buildings (technician_id, building_id)
      values (${technicianId}, '10000000-0000-4000-8000-000000000001')
    `;
    await sql`
      insert into app.technician_ticket_categories (technician_id, ticket_category_id)
      values (${technicianId}, '40000000-0000-4000-8000-000000000001')
    `;
    const fixtures = await sql<Array<{ id: string; status: string }>>`
      insert into app.tickets (reporter_id, room_id, category_id, title, description, priority, status, location_snapshot)
      values
        (${ids.reporterA}, '20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'Ticket assignment test', 'Deskripsi fixture assignment yang valid.', 'MEDIUM', 'TRIAGED', ${sql.json({ room: { name: "A-101" } })}),
        (${ids.reporterA}, '20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'Ticket resolved test', 'Deskripsi fixture resolusi yang valid.', 'HIGH', 'RESOLVED', ${sql.json({ room: { name: "A-101" } })}),
        (${ids.reporterB}, '20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'Ticket race test', 'Deskripsi fixture concurrency yang valid.', 'LOW', 'TRIAGED', ${sql.json({ room: { name: "A-101" } })}),
        (${ids.reporterB}, '20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', 'Ticket scope mismatch', 'Deskripsi fixture scope yang tidak sesuai.', 'LOW', 'TRIAGED', ${sql.json({ room: { name: "A-101" } })})
      returning id, status
    `;
    ticketWithAssignment = fixtures[0].id;
    resolvedTicket = fixtures[1].id;
    raceTicket = fixtures[2].id;
    mismatchedTicket = fixtures[3].id;
    await sql`
      insert into app.ticket_assignments (ticket_id, handler_type, internal_technician_id, assigned_by, handler_snapshot)
      values
        (${ticketWithAssignment}, 'INTERNAL', ${technicianId}, ${ids.coordinator}, ${sql.json({ type: "INTERNAL", technician_name: "Teknisi Integration" })}),
        (${resolvedTicket}, 'INTERNAL', ${technicianId}, ${ids.coordinator}, ${sql.json({ type: "INTERNAL", technician_name: "Teknisi Integration" })})
    `;
  }, 30_000);

  afterAll(async () => {
    if (sql) await sql.end({ timeout: 5 });
    if (supabase) {
      for (const user of authUsers) await supabase.auth.admin.deleteUser(user.id, false);
    }
  });

  it("RLS menyembunyikan ticket reporter lain", async () => {
    const rows = await actorTransaction(ids.reporterA, (tx) => tx`select id from app.tickets where id = ${raceTicket}`);
    expect(rows).toHaveLength(0);
  });

  it("membuat master teknisi otomatis dan menampilkan assignment kepada akun terkait", async () => {
    const technician = await sql<Array<{ name: string; is_active: boolean }>>`
      select name, is_active from app.technicians where id = ${technicianId}
    `;
    expect(technician[0]).toEqual({ name: "technician", is_active: true });

    const visible = await actorTransaction(ids.technician, (tx) => tx<Array<{ id: string }>>`
      select id from app.tickets where id = ${ticketWithAssignment}
    `);
    expect(visible).toHaveLength(1);
  });

  it("RLS mengizinkan reporter membuat ticket miliknya sendiri", async () => {
    const rows = await actorTransaction(ids.reporterA, async (tx) => {
      const context = await tx<Array<{ actor_id: string; actor_role: string }>>`
        select app.current_actor_id() as actor_id, app.current_actor_role() as actor_role
      `;
      expect(context[0]).toEqual({ actor_id: ids.reporterA, actor_role: "REPORTER" });
      return tx<Array<{ reporter_id: string; status: string }>>`
        insert into app.tickets (reporter_id, room_id, title, description, status, location_snapshot)
        values (
          ${ids.reporterA}, '20000000-0000-4000-8000-000000000001', 'Ticket reporter RLS',
          'Deskripsi ticket reporter untuk pengujian kebijakan insert.', 'SUBMITTED',
          ${tx.json({ room: { name: "A-101" } })}
        )
        returning reporter_id, status
      `;
    });
    expect(rows[0]).toEqual({ reporter_id: ids.reporterA, status: "SUBMITTED" });
  });

  it("partial unique index menolak assignment aktif kedua", async () => {
    await expect(actorTransaction(ids.coordinator, (tx) => tx`
      insert into app.ticket_assignments (ticket_id, handler_type, internal_technician_id, assigned_by, handler_snapshot)
      values (${ticketWithAssignment}, 'INTERNAL', ${technicianId}, ${ids.coordinator}, ${tx.json({ type: "INTERNAL" })})
    `)).rejects.toMatchObject({ code: "23505" });
  });

  it("database menolak teknisi yang bidangnya tidak sesuai ticket", async () => {
    await expect(actorTransaction(ids.coordinator, (tx) => tx`
      insert into app.ticket_assignments (ticket_id, handler_type, internal_technician_id, assigned_by, handler_snapshot)
      values (${mismatchedTicket}, 'INTERNAL', ${technicianId}, ${ids.coordinator}, ${tx.json({ type: "INTERNAL" })})
    `)).rejects.toMatchObject({ code: "23514" });
  });

  it("notifikasi assignment hanya dapat dibaca teknisi penerima", async () => {
    const assignments = await sql<Array<{ id: string }>>`
      select id from app.ticket_assignments where ticket_id = ${ticketWithAssignment}
    `;
    await actorTransaction(ids.coordinator, (tx) => tx`
      insert into app.notifications (recipient_id, ticket_id, assignment_id, title, body)
      values (${ids.technician}, ${ticketWithAssignment}, ${assignments[0].id}, 'Penugasan baru', 'Anda dipilih untuk menangani laporan ini.')
    `);
    const recipientRows = await actorTransaction(ids.technician, (tx) => tx`select id from app.notifications where ticket_id = ${ticketWithAssignment}`);
    const reporterRows = await actorTransaction(ids.reporterA, (tx) => tx`select id from app.notifications where ticket_id = ${ticketWithAssignment}`);
    const coordinatorRows = await actorTransaction(ids.coordinator, (tx) => tx`select id from app.notifications where ticket_id = ${ticketWithAssignment}`);
    expect(recipientRows).toHaveLength(1);
    expect(reporterRows).toHaveLength(0);
    expect(coordinatorRows).toHaveLength(0);
  });

  it("dua transaksi assignment bersamaan menghasilkan tepat satu pemenang", async () => {
    const attempt = () => actorTransaction(ids.coordinator, (tx) => tx`
      insert into app.ticket_assignments (ticket_id, handler_type, internal_technician_id, assigned_by, handler_snapshot)
      values (${raceTicket}, 'INTERNAL', ${technicianId}, ${ids.coordinator}, ${tx.json({ type: "INTERNAL" })})
    `);
    const results = await Promise.allSettled([attempt(), attempt()]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
  });

  it("ticket tidak dapat CLOSED tanpa verification ACCEPTED", async () => {
    const assignment = await sql<Array<{ id: string }>>`select id from app.ticket_assignments where ticket_id = ${resolvedTicket}`;
    await sql`
      insert into app.resolutions (ticket_id, assignment_id, recorded_by, action_summary, test_result, no_photo_reason, occurred_at, performer_snapshot)
      values (${resolvedTicket}, ${assignment[0].id}, ${ids.technician}, 'Perbaikan selesai', 'Uji fungsi berhasil', 'Fixture tanpa foto', clock_timestamp(), ${sql.json({ type: "INTERNAL" })})
    `;
    await actorTransaction(ids.coordinator, (tx) => tx`
      update app.ticket_assignments set status = 'COMPLETED', ended_at = clock_timestamp(), end_reason = 'Fixture close'
      where id = ${assignment[0].id}
    `);
    await expect(actorTransaction(ids.coordinator, (tx) => tx`
      update app.tickets set status = 'CLOSED', closed_at = clock_timestamp(), terminated_at = clock_timestamp(), version = version + 1
      where id = ${resolvedTicket}
    `)).rejects.toMatchObject({ code: "23514" });
  });

  it("database menolak dua booking aktif yang waktunya bertabrakan", async () => {
    const resourceId = "84000000-0000-4000-8000-000000000001";
    const startsAt = new Date("2035-01-02T09:00:00+07:00");
    const endsAt = new Date(startsAt.getTime() + 2 * 60 * 60_000);
    const inserted = await sql<Array<{ id: string }>>`
      insert into app.bookings
        (resource_id, requester_id, purpose, participant_count, starts_at, ends_at,
         status, decided_by, decided_at)
      values
        (${resourceId}, ${ids.reporterA}, 'Booking integration utama', 10, ${startsAt}, ${endsAt},
         'APPROVED', ${ids.admin}, clock_timestamp())
      returning id
    `;
    try {
      await expect(sql`
        insert into app.bookings
          (resource_id, requester_id, purpose, participant_count, starts_at, ends_at,
           status, decided_by, decided_at)
        values
          (${resourceId}, ${ids.reporterB}, 'Booking integration bentrok', 8,
           ${new Date(startsAt.getTime() + 30 * 60_000)}, ${new Date(endsAt.getTime() + 30 * 60_000)},
           'APPROVED', ${ids.admin}, clock_timestamp())
      `).rejects.toMatchObject({ code: "23P01" });
    } finally {
      await sql`delete from app.bookings where id = ${inserted[0].id}`;
    }
  });

  it("helpdesk remote mematuhi kebijakan lokasi dan notification membuat push outbox privat", async () => {
    const endpoint = `https://push.example.test/${crypto.randomUUID()}`;
    const subscriptions = await actorTransaction(ids.coordinator, (tx) => tx<Array<{ id: string }>>`
      insert into app.push_subscriptions (user_id, endpoint, p256dh, auth_secret)
      values (${ids.coordinator}, ${endpoint}, ${"A".repeat(65)}, ${"B".repeat(24)})
      returning id
    `);
    const tickets = await actorTransaction(ids.reporterA, (tx) => tx<Array<{ id: string }>>`
      insert into app.tickets
        (reporter_id, category_id, service_domain_id, title, description, location_snapshot)
      values
        (${ids.reporterA}, '40000000-0000-4000-8000-000000000005',
         'd0000000-0000-4000-8000-000000000002', 'Akun kampus terkunci',
         'Akun kampus tidak dapat digunakan untuk masuk ke layanan pembelajaran.',
         ${tx.json({ kind: "REMOTE" })})
      returning id
    `);
    let notificationId = "";
    try {
      await expect(actorTransaction(ids.reporterA, (tx) => tx`
        insert into app.tickets
          (reporter_id, category_id, service_domain_id, title, description, location_snapshot)
        values
          (${ids.reporterA}, '40000000-0000-4000-8000-000000000004',
           'd0000000-0000-4000-8000-000000000002', 'Wi-Fi tidak tersedia',
           'Jaringan Wi-Fi tidak terlihat pada perangkat pengujian.', ${tx.json({ kind: "REMOTE" })})
      `)).rejects.toMatchObject({ code: "23514" });

      const recipients = await actorTransaction(ids.reporterA, (tx) => tx<Array<{ user_id: string }>>`
        select user_id from app.ticket_notification_recipient_ids(${tickets[0].id}, false, true, false)
      `);
      expect(recipients).toContainEqual({ user_id: ids.coordinator });
      const policyCheck = await actorTransaction(ids.reporterA, (tx) => tx<Array<{ allowed: boolean }>>`
        select app.can_create_ticket_notification(${tickets[0].id}, ${ids.coordinator}) as allowed
      `);
      expect(policyCheck[0]?.allowed).toBe(true);

      const notificationInput = {
        recipientId: ids.coordinator,
        ticketId: tickets[0].id,
        type: "TICKET_UPDATE" as const,
        resourceType: "TICKET" as const,
        resourceId: tickets[0].id,
        eventKey: `INTEGRATION:${tickets[0].id}`,
        title: "Permintaan helpdesk baru",
        body: "Pelapor mengirim permintaan bantuan.",
        actionUrl: `/app/tickets/${tickets[0].id}`,
      };
      expect(await actorTransaction(ids.reporterA, (tx) => createNotification(tx, notificationInput))).toBe(true);
      expect(await actorTransaction(ids.reporterA, (tx) => createNotification(tx, notificationInput))).toBe(false);
      const notifications = await sql<Array<{ id: string }>>`
        select id from app.notifications where recipient_id = ${ids.coordinator}
          and event_key = ${`INTEGRATION:${tickets[0].id}`}
      `;
      notificationId = notifications[0].id;
      const deliveries = await sql`
        select id from app.push_deliveries
        where notification_id = ${notificationId} and subscription_id = ${subscriptions[0].id}
      `;
      expect(deliveries).toHaveLength(1);
    } finally {
      if (notificationId) await sql`delete from app.notifications where id = ${notificationId}`;
      await sql`delete from app.push_subscriptions where id = ${subscriptions[0].id}`;
      await sql`delete from app.tickets where id = ${tickets[0].id}`;
    }
  });

  it("database menolak satu aset dialokasikan pada periode pinjaman yang bertabrakan", async () => {
    const startsAt = new Date(Date.now() + 45 * 86_400_000);
    const endsAt = new Date(startsAt.getTime() + 24 * 60 * 60_000);
    const loans = await actorTransaction(ids.reporterA, (tx) => tx<Array<{ id: string }>>`
      insert into app.loan_requests (requester_id, purpose, needed_from, due_at)
      values
        (${ids.reporterA}, 'Pinjaman integration pertama', ${startsAt}, ${endsAt}),
        (${ids.reporterA}, 'Pinjaman integration kedua', ${startsAt}, ${endsAt})
      returning id
    `);
    try {
      await actorTransaction(ids.admin, (tx) => tx`
        insert into app.loan_allocations
          (loan_request_id, asset_id, allocated_by, allocation_start, allocation_end)
        values
          (${loans[0].id}, '86000000-0000-4000-8000-000000000001', ${ids.admin}, ${startsAt}, ${endsAt})
      `);
      await expect(actorTransaction(ids.admin, (tx) => tx`
        insert into app.loan_allocations
          (loan_request_id, asset_id, allocated_by, allocation_start, allocation_end)
        values
          (${loans[1].id}, '86000000-0000-4000-8000-000000000001', ${ids.admin}, ${startsAt}, ${endsAt})
      `)).rejects.toMatchObject({ code: "23P01" });
    } finally {
      await sql`delete from app.loan_allocations where loan_request_id in ${sql(loans.map((loan) => loan.id))}`;
      await sql`delete from app.loan_requests where id in ${sql(loans.map((loan) => loan.id))}`;
    }
  });

  it("job deadline membuat reminder privat, mengantrikan push, dan aman dieksekusi ulang", async () => {
    const evaluatedAt = new Date("2030-01-15T00:00:00.000Z");
    const dueSoonAt = new Date("2030-01-16T00:00:00.000Z");
    const overdueAt = new Date("2030-01-14T12:00:00.000Z");
    const neededFrom = new Date("2030-01-12T00:00:00.000Z");
    const loans = await sql<Array<{ id: string }>>`
      insert into app.loan_requests
        (requester_id, purpose, needed_from, due_at, status, decided_by, decided_at,
         checked_out_by, checked_out_at)
      values
        (${ids.reporterA}, 'Reminder integration mendekati batas', ${neededFrom}, ${dueSoonAt},
         'ON_LOAN', ${ids.admin}, ${neededFrom}, ${ids.admin}, ${neededFrom}),
        (${ids.reporterB}, 'Reminder integration melewati batas', ${neededFrom}, ${overdueAt},
         'ON_LOAN', ${ids.admin}, ${neededFrom}, ${ids.admin}, ${neededFrom})
      returning id
    `;
    const endpoint = `https://push.example.test/reminder-${crypto.randomUUID()}`;
    const subscriptions = await actorTransaction(ids.reporterA, (tx) => tx<Array<{ id: string }>>`
      insert into app.push_subscriptions (user_id, endpoint, p256dh, auth_secret)
      values (${ids.reporterA}, ${endpoint}, ${"A".repeat(65)}, ${"B".repeat(24)})
      returning id
    `);

    try {
      const admins = await sql<Array<{ id: string }>>`
        select user_id as id from app.active_user_ids_for_role('ADMIN')
      `;
      const first = await sql.begin((tx) => enqueueLoanReminderNotifications(tx, evaluatedAt));
      expect(first).toMatchObject({
        candidates: 2,
        due_soon_loans: 1,
        overdue_loans: 1,
        notifications_created: 2 + admins.length,
      });

      const second = await sql.begin((tx) => enqueueLoanReminderNotifications(tx, evaluatedAt));
      expect(second.notifications_created).toBe(0);

      const notifications = await sql<Array<{ id: string; recipient_id: string; resource_id: string; event_key: string }>>`
        select id, recipient_id, resource_id, event_key
        from app.notifications
        where resource_id in ${sql(loans.map((loan) => loan.id))}
        order by recipient_id, event_key
      `;
      expect(notifications).toHaveLength(2 + admins.length);
      expect(notifications.filter((item) => item.resource_id === loans[0].id)).toHaveLength(1);
      expect(notifications.filter((item) => item.resource_id === loans[1].id)).toHaveLength(1 + admins.length);

      const delivery = await sql`
        select delivery.id
        from app.push_deliveries delivery
        join app.notifications notification on notification.id = delivery.notification_id
        where delivery.subscription_id = ${subscriptions[0].id}
          and notification.resource_id = ${loans[0].id}
      `;
      expect(delivery).toHaveLength(1);

      const hiddenFromOtherReporter = await actorTransaction(ids.reporterA, (tx) => tx`
        select id from app.notifications where resource_id = ${loans[1].id}
      `);
      expect(hiddenFromOtherReporter).toHaveLength(0);

      const dueSoonLoans = await actorTransaction(ids.admin, (tx) => listLoans(tx, {
        deadline: "DUE_SOON",
        evaluatedAt,
      }));
      const overdueLoans = await actorTransaction(ids.admin, (tx) => listLoans(tx, {
        deadline: "OVERDUE",
        evaluatedAt,
      }));
      expect(dueSoonLoans.items.map((loan) => String(loan.id))).toContain(loans[0].id);
      expect(dueSoonLoans.items.map((loan) => String(loan.deadline_state))).toContain("DUE_SOON");
      expect(overdueLoans.items.map((loan) => String(loan.id))).toContain(loans[1].id);
      expect(overdueLoans.items.map((loan) => String(loan.deadline_state))).toContain("OVERDUE");
    } finally {
      await sql`delete from app.notifications where resource_id in ${sql(loans.map((loan) => loan.id))}`;
      await sql`delete from app.push_subscriptions where id = ${subscriptions[0].id}`;
      await sql`delete from app.loan_requests where id in ${sql(loans.map((loan) => loan.id))}`;
    }
  });

  it("monitoring job dan outbox hanya menampilkan ringkasan kepada Admin", async () => {
    class IntentionalRollback extends Error {}

    const requestId = crypto.randomUUID();
    const evaluatedAt = new Date();
    let assertionsCompleted = false;
    try {
      await sql.begin(async (tx) => {
        await insertLoanReminderJobRun(tx, {
          requestId,
          status: "SUCCEEDED",
          startedAt: evaluatedAt,
          completedAt: new Date(evaluatedAt.getTime() + 250),
          reminders: {
            evaluated_at: evaluatedAt.toISOString(),
            due_soon_window_hours: 48,
            candidates: 2,
            due_soon_loans: 1,
            overdue_loans: 1,
            notifications_created: 3,
          },
          push: {
            configured: true,
            processed: 1,
            delivered: 1,
            failed: 0,
            retry_scheduled: 0,
            subscriptions_revoked: 0,
          },
        });

        const subscriptions = await tx<Array<{ id: string }>>`
          insert into app.push_subscriptions (user_id, endpoint, p256dh, auth_secret)
          values (
            ${ids.reporterA},
            ${`https://push.example.test/monitor-${crypto.randomUUID()}`},
            ${"C".repeat(65)},
            ${"D".repeat(24)}
          )
          returning id
        `;
        const notifications = await tx<Array<{ id: string }>>`
          insert into app.notifications
            (recipient_id, ticket_id, type, title, body, resource_type, resource_id, event_key, action_url)
          values (
            ${ids.reporterA},
            ${ticketWithAssignment},
            'TICKET_UPDATE',
            'Fixture monitoring push',
            'Fixture privat untuk menguji ringkasan outbox.',
            'TICKET',
            ${ticketWithAssignment},
            ${`MONITOR:${requestId}`},
            ${`/app/tickets/${ticketWithAssignment}`}
          )
          returning id
        `;

        await tx`set local role fixflow_runtime`;
        await tx`select set_config('app.actor_id', ${ids.admin}, true)`;
        const adminView = await loanReminderMonitoring(tx, new Date(evaluatedAt.getTime() + 1_000));
        expect(adminView.health).toBe("HEALTHY");
        expect(adminView.recentRuns[0]).toMatchObject({ requestId, status: "SUCCEEDED", durationMs: 250 });
        expect(adminView.deliveries.pending).toBeGreaterThanOrEqual(1);

        await tx`reset role`;
        await tx`set local role fixflow_runtime`;
        await tx`select set_config('app.actor_id', ${ids.reporterA}, true)`;
        const reporterView = await loanReminderMonitoring(tx, new Date(evaluatedAt.getTime() + 1_000));
        expect(reporterView.recentRuns).toHaveLength(0);
        expect(reporterView.deliveries.pending).toBe(0);

        const reporterDeliveries = await tx`
          select id from app.push_deliveries
          where notification_id = ${notifications[0].id}
            and subscription_id = ${subscriptions[0].id}
        `;
        expect(reporterDeliveries).toHaveLength(0);
        assertionsCompleted = true;
        throw new IntentionalRollback();
      });
    } catch (error) {
      if (!(error instanceof IntentionalRollback)) throw error;
    }
    expect(assertionsCompleted).toBe(true);
  });
});
