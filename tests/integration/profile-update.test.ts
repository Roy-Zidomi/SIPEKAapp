import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import postgres, { type Sql, type TransactionSql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const run = process.env.RUN_DB_INTEGRATION === "1";
const suite = run ? describe : describe.skip;

suite("self-service profile update", () => {
  let sql: Sql;
  let supabase: SupabaseClient;
  let userId = "";

  async function actorTransaction<T>(callback: (tx: TransactionSql) => Promise<T>) {
    return sql.begin(async (tx) => {
      await tx`set local role fixflow_runtime`;
      await tx`select set_config('app.actor_id', ${userId}, true)`;
      return callback(tx);
    });
  }

  beforeAll(async () => {
    sql = postgres(process.env.DATABASE_URL!, { max: 2, prepare: false });
    supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const email = `profile.${crypto.randomUUID()}@example.test`;
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password: "Integration-Aman1!",
      email_confirm: true,
      user_metadata: {
        display_name: "Profil Awal",
        registration_source: "SELF_SERVICE_REPORTER",
      },
    });
    if (error || !data.user) throw error ?? new Error("Auth fixture failed");
    userId = data.user.id;
  });

  afterAll(async () => {
    if (sql && userId) await sql`delete from app.users where id = ${userId}`;
    if (supabase && userId) {
      const { error } = await supabase.auth.admin.deleteUser(userId, false);
      if (error) throw error;
    }
    if (sql) await sql.end({ timeout: 5 });
  });

  it("mengubah nama dan path avatar milik akun aktif", async () => {
    const avatarPath = `${userId}/${crypto.randomUUID()}.png`;
    const rows = await actorTransaction((tx) => tx<Array<{
      user_id: string;
      display_name: string;
      role: string;
      avatar_path: string;
    }>>`
      select user_id, display_name, role, avatar_path
      from app.update_own_profile(${"  Profil   Baru  "}, ${avatarPath})
    `);

    expect(rows[0]).toEqual({
      user_id: userId,
      display_name: "Profil Baru",
      role: "REPORTER",
      avatar_path: avatarPath,
    });
  });

  it("menolak path avatar milik akun lain", async () => {
    const foreignPath = `${crypto.randomUUID()}/${crypto.randomUUID()}.png`;
    await expect(actorTransaction((tx) => tx`
      select * from app.update_own_profile('Profil Aman', ${foreignPath})
    `)).rejects.toMatchObject({ code: "23514" });
  });
});
