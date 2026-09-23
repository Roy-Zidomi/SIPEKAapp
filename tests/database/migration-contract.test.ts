import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(resolve("supabase/migrations/202609210001_initial_schema.sql"), "utf8");
const registrationMigration = readFileSync(resolve("supabase/migrations/202609220002_reporter_self_registration.sql"), "utf8");
const profileMigration = readFileSync(resolve("supabase/migrations/202609230003_user_profiles.sql"), "utf8");

describe("database migration contract", () => {
  it("menyimpan domain pada schema privat dan menutup akses browser langsung", () => {
    expect(migration).toContain("create schema if not exists app");
    expect(migration).toContain("revoke all on schema app from public, anon, authenticated");
    expect(migration).toContain("create role fixflow_runtime");
  });

  it("menegakkan satu assignment aktif dan satu resolusi pending", () => {
    expect(migration).toMatch(/unique index ticket_assignments_one_active_idx[\s\S]+where status = 'ACTIVE'/);
    expect(migration).toMatch(/unique index resolutions_one_pending_idx[\s\S]+where status = 'PENDING'/);
  });

  it("menjaga ticket CLOSED hanya setelah verifikasi diterima", () => {
    expect(migration).toContain("create function app.validate_closed_ticket()");
    expect(migration).toContain("Closed ticket requires an accepted verification");
  });

  it("tidak memasukkan tabel fitur Versi 1", () => {
    expect(migration).not.toMatch(/create table app\.(notifications|sla_rules)/);
  });

  it("mengunci registrasi mandiri ke role REPORTER", () => {
    expect(registrationMigration).toContain("registration_source', '') <> 'SELF_SERVICE_REPORTER'");
    expect(registrationMigration).toContain("where code = 'REPORTER'");
    expect(registrationMigration).not.toMatch(/raw_user_meta_data\s*->>\s*'role'/);
  });

  it("menyimpan foto profil secara privat dan membatasi perubahan ke pemilik akun", () => {
    expect(profileMigration).toContain("add column if not exists avatar_path");
    expect(profileMigration).toContain("create or replace function app.update_own_profile");
    expect(profileMigration).toContain("p_avatar_path not like actor_id::text || '/%'");
    expect(profileMigration).toContain("grant execute on function app.update_own_profile(text, text) to fixflow_runtime");
    expect(profileMigration).toMatch(/'profile-avatars'[\s\S]+false,[\s\S]+1000000/);
  });
});
