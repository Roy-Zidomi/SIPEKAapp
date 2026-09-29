import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import postgres, { type Sql, type TransactionSql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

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
});
