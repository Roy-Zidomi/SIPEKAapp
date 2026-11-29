import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(resolve("supabase/migrations/202609210001_initial_schema.sql"), "utf8");
const registrationMigration = readFileSync(resolve("supabase/migrations/202609220002_reporter_self_registration.sql"), "utf8");
const profileMigration = readFileSync(resolve("supabase/migrations/202609230003_user_profiles.sql"), "utf8");
const technicianAccountMigration = readFileSync(resolve("supabase/migrations/202609260004_internal_technician_accounts.sql"), "utf8");
const technicianScopeMigration = readFileSync(resolve("supabase/migrations/202609280005_technician_scopes_notifications.sql"), "utf8");
const serviceDomainMigration = readFileSync(resolve("supabase/migrations/202609290006_service_domains_notifications.sql"), "utf8");
const readinessMigration = readFileSync(resolve("supabase/migrations/202609290007_room_readiness.sql"), "utf8");
const bookingMigration = readFileSync(resolve("supabase/migrations/202609290008_bookings.sql"), "utf8");
const loanMigration = readFileSync(resolve("supabase/migrations/202609290009_equipment_loans.sql"), "utf8");
const pushMigration = readFileSync(resolve("supabase/migrations/202609300010_browser_push_notifications.sql"), "utf8");
const notificationCompatibilityMigration = readFileSync(resolve("supabase/migrations/202609300011_notification_insert_compatibility.sql"), "utf8");
const notificationPolicyFixMigration = readFileSync(resolve("supabase/migrations/202609300012_ticket_notification_policy_fix.sql"), "utf8");
const notificationIdempotencyMigration = readFileSync(resolve("supabase/migrations/202610070013_notification_idempotency_function.sql"), "utf8");
const pushMonitoringMigration = readFileSync(resolve("supabase/migrations/202610070014_push_delivery_admin_monitoring.sql"), "utf8");
const resourceManagementMigration = readFileSync(resolve("supabase/migrations/202610290026_booking_resource_management.sql"), "utf8");
const activityBrowsingMigration = readFileSync(resolve("supabase/migrations/202610290027_activity_log_browsing.sql"), "utf8");
const holidayMigration = readFileSync(resolve("supabase/migrations/202611290031_service_holidays.sql"), "utf8");
const emailMigration = readFileSync(resolve("supabase/migrations/202611290032_email_notifications.sql"), "utf8");
const announcementMigration = readFileSync(resolve("supabase/migrations/202611290033_service_announcements.sql"), "utf8");
const announcementTicketMigration = readFileSync(resolve("supabase/migrations/202611290034_announcement_ticket_link.sql"), "utf8");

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

  it("tidak memasukkan SLA otomatis yang belum termasuk cakupan", () => {
    expect(migration).not.toMatch(/create table app\.sla_rules/);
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

  it("menjaga setiap akun TECHNICIAN terhubung dengan master teknisi internal", () => {
    expect(technicianAccountMigration).toContain("create or replace function app.sync_internal_technician_profile()");
    expect(technicianAccountMigration).toContain("create trigger users_sync_internal_technician");
    expect(technicianAccountMigration).toContain("on conflict (user_id) do update");
    expect(technicianAccountMigration).toContain("where role.code = 'TECHNICIAN'");
  });

  it("membatasi teknisi berdasarkan gedung dan kategori serta mengirim notifikasi privat", () => {
    expect(technicianScopeMigration).toContain("create table app.technician_buildings");
    expect(technicianScopeMigration).toContain("create table app.technician_ticket_categories");
    expect(technicianScopeMigration).toContain("Internal technician does not match ticket building and category");
    expect(technicianScopeMigration).toContain("create table app.notifications");
    expect(technicianScopeMigration).toContain("recipient_id = app.current_actor_id()");
    for (const code of ["'TULT'", "'GKU'", "'A'", "'B'", "'C'", "'D'", "'E'"]) {
      expect(technicianScopeMigration).toContain(code);
    }
  });

  it("menambahkan domain layanan, lokasi bersyarat, dan notifikasi lintas modul", () => {
    expect(serviceDomainMigration).toContain("create table app.service_domains");
    expect(serviceDomainMigration).toContain("alter column room_id drop not null");
    expect(serviceDomainMigration).toContain("Ticket category requires a room");
    expect(serviceDomainMigration).toContain("not category.requires_building_scope");
    expect(serviceDomainMigration).toContain("notifications_event_key_key unique (recipient_id, event_key)");
    expect(serviceDomainMigration).toContain("new.assignment_id is distinct from old.assignment_id");
    for (const code of ["'FACILITY'", "'IT_SUPPORT'", "'LEARNING_SUPPORT'"]) {
      expect(serviceDomainMigration).toContain(code);
    }
  });

  it("menjaga checklist kesiapan final, privat, dan terhubung ke ticket kritis", () => {
    expect(readinessMigration).toContain("create table app.room_readiness_checks");
    expect(readinessMigration).toContain("create table app.room_readiness_results");
    expect(readinessMigration).toContain("create table app.readiness_issue_tickets");
    expect(readinessMigration).toContain("Readiness check requires every template item");
    expect(readinessMigration).toContain("Critical readiness failure requires a linked ticket");
    expect(readinessMigration).toContain("create function app.readiness_room_summaries");
    expect(readinessMigration).toContain("origin_type = 'READINESS'");
  });

  it("mencegah double booking dan membatasi detail ke pemilik atau Admin", () => {
    expect(bookingMigration).toContain("create table app.bookable_resources");
    expect(bookingMigration).toContain("create table app.bookings");
    expect(bookingMigration).toContain("bookings_no_active_overlap");
    expect(bookingMigration).toContain("tstzrange(starts_at, ends_at, '[)') with &&");
    expect(bookingMigration).toContain("requester_id = app.current_actor_id() or app.current_actor_role() = 'ADMIN'");
    expect(bookingMigration).toContain("create function app.booking_slot_available");
  });

  it("melacak aset pinjaman serial dan membuat ticket saat alat kembali rusak", () => {
    expect(loanMigration).toContain("create table app.equipment_assets");
    expect(loanMigration).toContain("create table app.loan_allocations");
    expect(loanMigration).toContain("loan_allocations_no_active_overlap");
    expect(loanMigration).toContain("create table app.loan_issue_tickets");
    expect(loanMigration).toContain("origin_type = 'LOAN'");
    expect(loanMigration).toContain("requester_id = app.current_actor_id() or app.current_actor_role() = 'ADMIN'");
    expect(loanMigration).toContain("create function app.equipment_type_available_count");
  });

  it("mengantrikan push per perangkat dan menjaga inbox sebagai sumber utama", () => {
    expect(pushMigration).toContain("create table app.push_subscriptions");
    expect(pushMigration).toContain("create table app.push_deliveries");
    expect(pushMigration).toContain("create trigger notifications_queue_push");
    expect(pushMigration).toContain("user_id = app.current_actor_id()");
    expect(pushMigration).toContain("create function app.ticket_notification_recipient_ids");
    expect(pushMigration).toContain("notifications_ticket_update_create");
    expect(notificationCompatibilityMigration).toContain("create trigger notifications_hydrate_defaults");
    expect(notificationCompatibilityMigration).toContain("new.resource_id := coalesce(new.resource_id, new.ticket_id)");
    expect(notificationPolicyFixMigration).toContain("create function app.can_create_ticket_notification");
    expect(notificationPolicyFixMigration).toContain("app.can_create_ticket_notification(resource_id, recipient_id)");
    expect(notificationIdempotencyMigration).toContain("create function app.create_notification_if_absent");
    expect(notificationIdempotencyMigration).toContain("security invoker");
    expect(notificationIdempotencyMigration).toContain("violated_constraint = 'notifications_event_key_key'");
  });

  it("mengizinkan Admin menghapus penutupan ruang dan fitur ruang tanpa membuka tabel lain", () => {
    expect(bookingMigration).toContain("create policy resource_blackouts_admin on app.resource_blackouts for all");
    expect(bookingMigration).toContain("create policy bookable_resource_features_admin_write on app.bookable_resource_features for all");
    expect(resourceManagementMigration).toContain("grant delete on app.resource_blackouts, app.bookable_resource_features to fixflow_runtime");
    expect(resourceManagementMigration).not.toMatch(/grant delete on app\.bookings/);
  });

  it("menjaga log aktivitas hanya terbaca Admin dan terindeks untuk ditelusuri", () => {
    expect(migration).toContain("create policy activity_admin_read on app.activity_logs for select to fixflow_runtime");
    expect(migration).toContain("create trigger activity_logs_append_only");
    expect(activityBrowsingMigration).toContain("activity_logs (created_at desc, id desc)");
    expect(activityBrowsingMigration).toContain("activity_logs (actor_id, created_at desc) where actor_id is not null");
    expect(activityBrowsingMigration).not.toMatch(/grant|policy/i);
  });

  it("melewati hari libur yang dicatat Admin saat menghitung hari kerja", () => {
    expect(holidayMigration).toContain("create table app.service_holidays");
    expect(holidayMigration).toMatch(/create policy service_holidays_admin_insert[\s\S]+app\.current_actor_role\(\) = 'ADMIN' and created_by = app\.current_actor_id\(\)/);
    expect(holidayMigration).toMatch(/create policy service_holidays_admin_delete[\s\S]+using \(app\.current_actor_role\(\) = 'ADMIN'\)/);
    expect(holidayMigration).toContain("grant select, insert, delete on app.service_holidays to fixflow_runtime");
    expect(holidayMigration).not.toMatch(/grant[^;]*update[^;]*service_holidays/);
    expect(holidayMigration).toContain("create or replace function app.add_working_days(p_from timestamptz, p_days integer)");
    expect(holidayMigration).toContain("where holiday.holiday_date = local_time::date");
  });

  it("mengantrekan email hanya untuk penerima aktif yang ikut serta, dan membatasi outbox untuk Administrator", () => {
    expect(emailMigration).toContain("email_enabled boolean not null default false");
    expect(emailMigration).toMatch(/create policy notification_preferences_owner_read[\s\S]+using \(user_id = app\.current_actor_id\(\)\)/);
    expect(emailMigration).toMatch(/create policy notification_preferences_owner_update[\s\S]+with check \(user_id = app\.current_actor_id\(\)\)/);
    expect(emailMigration).toContain("grant select, insert, update on app.notification_preferences to fixflow_runtime");
    expect(emailMigration).not.toMatch(/grant[^;]*delete[^;]*notification_preferences/);
    expect(emailMigration).toContain("notification_id uuid not null unique references app.notifications(id)");
    expect(emailMigration).toMatch(/and preference\.email_enabled\s+and recipient\.is_active/);
    expect(emailMigration).toContain("after insert on app.notifications");
    expect(emailMigration).toContain("create policy email_deliveries_admin_read");
    expect(emailMigration).toContain("grant select on app.email_deliveries to fixflow_runtime");
    expect(emailMigration).not.toMatch(/grant[^;]*(insert|update|delete)[^;]*email_deliveries/);
    expect(emailMigration).toContain("revoke all on function app.queue_notification_email() from public, anon, authenticated");
  });

  it("pengumuman dibaca semua akun, diterbitkan staf, dan dibekukan setelah berakhir", () => {
    expect(announcementMigration).toContain("create table app.service_announcements");
    expect(announcementMigration).toContain("check (ends_at > starts_at and ends_at <= starts_at + interval '31 days')");
    expect(announcementMigration).toMatch(/create policy service_announcements_read[\s\S]+using \(app\.current_actor_role\(\) is not null\)/);
    expect(announcementMigration).toMatch(/create policy service_announcements_staff_create[\s\S]+app\.current_actor_role\(\) in \('COORDINATOR', 'ADMIN'\)[\s\S]+created_by = app\.current_actor_id\(\)/);
    expect(announcementMigration).toMatch(/create policy service_announcements_staff_update[\s\S]+updated_by = app\.current_actor_id\(\)/);
    expect(announcementMigration).toContain("grant select, insert, update on app.service_announcements to fixflow_runtime");
    expect(announcementMigration).not.toMatch(/grant[^;]*delete[^;]*service_announcements/);
    expect(announcementMigration).toMatch(/if old\.ended_at is not null then\s+raise exception/);
  });

  it("laporan yang ditautkan pengumuman hanya membuka nomor, status, dan status ikut kepada pembacanya", () => {
    expect(announcementTicketMigration).toContain("add column ticket_id uuid references app.tickets(id)");
    expect(announcementTicketMigration).toMatch(/create function app\.announcement_ticket\(p_ticket_id uuid\)[\s\S]+security definer/);
    expect(announcementTicketMigration).toContain("returns table (id uuid, ticket_number text, status text, is_mine boolean, is_following boolean, can_follow boolean)");
    expect(announcementTicketMigration).toMatch(/exists \(select 1 from app\.service_announcements announcement where announcement\.ticket_id = ticket\.id\)/);
    expect(announcementTicketMigration).toContain("grant execute on function app.announcement_ticket(uuid) to fixflow_runtime");
    expect(announcementTicketMigration).not.toMatch(/grant[^;]*on app\.tickets/);
  });

  it("membatasi monitoring outbox push hanya untuk Administrator", () => {
    expect(pushMonitoringMigration).toContain("create policy push_deliveries_admin_read");
    expect(pushMonitoringMigration).toContain("app.current_actor_role() = 'ADMIN'");
    expect(pushMonitoringMigration).toContain("grant select on app.push_deliveries to fixflow_runtime");
  });
});
