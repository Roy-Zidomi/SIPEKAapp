import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const run = process.env.RUN_DB_INTEGRATION === "1";
const suite = run ? describe : describe.skip;

suite("self-service reporter provisioning", () => {
  let sql: Sql;
  let supabase: SupabaseClient;
  const createdUserIds: string[] = [];

  beforeAll(() => {
    sql = postgres(process.env.DATABASE_URL!, { max: 2, prepare: false });
    supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  });

  afterAll(async () => {
    for (const userId of createdUserIds) {
      await sql`delete from app.users where id = ${userId}`;
      const { error } = await supabase.auth.admin.deleteUser(userId, false);
      if (error) throw error;
    }
    await sql.end({ timeout: 5 });
  });

  it("creates only a REPORTER profile for self-service metadata", async () => {
    const email = `self-service.${crypto.randomUUID()}@example.test`;
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password: "Integration-Aman1!",
      email_confirm: true,
      user_metadata: {
        display_name: "Pelapor Mandiri",
        registration_source: "SELF_SERVICE_REPORTER",
        role: "ADMIN",
      },
    });
    if (error || !data.user) throw error ?? new Error("Auth fixture failed");
    createdUserIds.push(data.user.id);

    const rows = await sql<Array<{ display_name: string; email: string; role: string; must_change_password: boolean }>>`
      select app_user.display_name, app_user.email, role.code as role, app_user.must_change_password
      from app.users app_user
      join app.roles role on role.id = app_user.role_id
      where app_user.id = ${data.user.id}
    `;

    expect(rows[0]).toEqual({
      display_name: "Pelapor Mandiri",
      email,
      role: "REPORTER",
      must_change_password: false,
    });
  });
});
