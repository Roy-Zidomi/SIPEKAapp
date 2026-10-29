import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";

if (existsSync(".env.local")) loadEnvFile(".env.local");

const required = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY", "DATABASE_MIGRATION_URL", "BOOTSTRAP_ADMIN_EMAIL", "BOOTSTRAP_ADMIN_PASSWORD"] as const;
for (const name of required) {
  if (!process.env[name]) throw new Error(`${name} wajib tersedia di .env.local.`);
  if (/replace-with|YOUR_PROJECT_REF|YOUR_DATABASE_PASSWORD|YOUR_POOLER_HOST/.test(process.env[name]!)) {
    throw new Error(`${name} masih berupa contoh. Isi konfigurasi sebelum bootstrap admin.`);
  }
}

const email = process.env.BOOTSTRAP_ADMIN_EMAIL!.trim().toLowerCase();
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD!;
if (password.length < 12) throw new Error("BOOTSTRAP_ADMIN_PASSWORD minimal 12 karakter.");

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const migrationUrl = process.env.DATABASE_MIGRATION_URL!;
const isLocalDatabase = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(migrationUrl).hostname);
const sql = postgres(migrationUrl, { prepare: false, max: 1, ssl: isLocalDatabase ? false : "require" });

try {
  let authUser = null;
  for (let page = 1; page <= 10 && !authUser; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw error;
    authUser = data.users.find((user) => user.email?.toLowerCase() === email) ?? null;
    if (data.users.length < 100) break;
  }
  if (!authUser) {
    const { data, error } = await supabase.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { display_name: "Administrator SIPEKA" },
    });
    if (error || !data.user) throw error ?? new Error("Auth user tidak terbentuk.");
    authUser = data.user;
  } else {
    const { data, error } = await supabase.auth.admin.updateUserById(authUser.id, {
      password,
      email_confirm: true,
      user_metadata: { ...authUser.user_metadata, display_name: "Administrator SIPEKA" },
    });
    if (error || !data.user) throw error ?? new Error("Auth user admin tidak dapat diperbarui.");
    authUser = data.user;
  }

  await sql.begin(async (tx) => {
    await tx`
      insert into app.users (id, role_id, display_name, email, is_active, must_change_password)
      select ${authUser.id}, role.id, 'Administrator SIPEKA', ${email}, true, false
      from app.roles role where role.code = 'ADMIN'
      on conflict (id) do update set role_id = excluded.role_id, email = excluded.email, is_active = true
    `;
    await tx`
      insert into app.service_settings
        (id, unit_name, timezone, storage_soft_limit_bytes, storage_hard_limit_bytes, ticket_upload_limit_bytes, updated_by)
      values (1, 'Unit Fasilitas Demo', 'Asia/Jakarta', 700000000, 800000000, 12000000, ${authUser.id})
      on conflict (id) do update set updated_by = excluded.updated_by, updated_at = clock_timestamp()
    `;
  });
  console.log(`Admin siap: ${email}`);
  console.log("Password tidak ditampilkan. Gunakan nilai BOOTSTRAP_ADMIN_PASSWORD dari environment lokal Anda.");
} finally {
  await sql.end({ timeout: 5 });
}
