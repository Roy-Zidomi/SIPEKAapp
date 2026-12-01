import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import postgres, { type Sql, type TransactionSql } from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { Actor } from "@/lib/auth/actor";
import { createManagedUser, updateManagedUser } from "@/modules/admin/users";
import { cancelBooking, checkOutBooking, createBooking, createResourceBlackout, decideBooking, setBookableResourceActive } from "@/modules/bookings/commands";
import { bookingDetail } from "@/modules/bookings/queries";
import {
  cancelLoan, changeEquipmentAssetStatus, checkoutLoan, createLoanRequest, decideLoan, reportLoanReturn, returnLoan, setEquipmentTypeActive,
} from "@/modules/loans/commands";
import { loanDetail } from "@/modules/loans/queries";
import {
  announcementInputSchema, currentAnnouncements, endAnnouncement, publishAnnouncement, recentAnnouncements, updateAnnouncement,
} from "@/modules/announcements/service";
import { loanReminderMonitoring } from "@/modules/loans/reminder-monitoring";
import { setEmailPreference } from "@/modules/notifications/email-preferences";
import { dispatchPendingEmails, type OutgoingEmail, type SendEmail } from "@/modules/notifications/email-service";
import { failUndeliverablePushes } from "@/modules/notifications/push-service";
import { serviceAnalytics, ticketAnalytics } from "@/modules/analytics/queries";
import { cleanupAttachments } from "@/modules/attachments/cleanup";
import { closeStaleBookings, closeStaleLoans, pruneExpiredRecords } from "@/modules/housekeeping/service";
import { listBookableResources, resourceWeekSchedule } from "@/modules/bookings/queries";
import { createReadinessCheck } from "@/modules/readiness/commands";
import { recurringProblems, roomHistory } from "@/modules/rooms/history";
import {
  addComment, addWorkLog, assignTicket, createTicket, markDuplicate, submitResolution, supplyInformation, transitionTicket, triageTicket, verifyResolution,
} from "@/modules/tickets/commands";
import { duplicateCandidates, duplicateCount, duplicateTarget, ticketDetail } from "@/modules/tickets/queries";
import { submitTicketFeedback } from "@/modules/tickets/feedback";
import { followedTicketSummary, followTicket, roomOpenTickets, unfollowTicket } from "@/modules/tickets/followers";
import { listTickets, parseTicketFilters } from "@/modules/tickets/list";
import {
  addServiceHoliday, holidayWindow, listServiceHolidays, removeServiceHoliday, reviseTicketTarget, updatePriorityTargets,
} from "@/modules/tickets/target-settings";
import { updateVerificationRule, verificationRule } from "@/modules/tickets/verification-rule";
import { technicianOptions } from "@/modules/tickets/technician-options";
import { createHelpdeskTicket } from "@/modules/helpdesk/commands";
import { addCalendarDays, calendarWeekday } from "@/lib/format/datetime";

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
const wifiCategoryId = "40000000-0000-4000-8000-000000000004";
const lmsCategoryId = "40000000-0000-4000-8000-000000000006";
const gkuBuildingId = "10000000-0000-4000-8000-000000000004";

// These tests call the same command functions as the Route Handlers, inside a
// transaction that runs as fixflow_runtime, so every RLS policy applies.
suite("Service workflows through the runtime role", () => {
  let sql: Sql;
  let supabase: SupabaseClient;
  const authUsers: User[] = [];
  const actors = {} as Record<"reporter" | "coordinator" | "coordinator2" | "technician" | "technician2" | "admin", Actor>;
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
      ["reporter", "REPORTER"], ["coordinator", "COORDINATOR"], ["coordinator2", "COORDINATOR"], ["technician", "TECHNICIAN"], ["technician2", "TECHNICIAN"], ["admin", "ADMIN"],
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

  it("pemohon melaporkan selesai meminjam dengan foto, Admin melihatnya lalu mencatat pengembalian", async () => {
    const assetCode = `PRJ-RET-${crypto.randomUUID().slice(0, 8)}`.toUpperCase();
    const asset = (await sql<Array<{ id: string }>>`
      insert into app.equipment_assets (equipment_type_id, home_room_id, asset_code, name, condition)
      values (${projectorTypeId}, ${tultRoomId}, ${assetCode}, 'Proyektor laporan selesai', 'GOOD')
      returning id
    `)[0];
    const photo = async () => (await sql<Array<{ id: string }>>`
      insert into app.attachments (uploaded_by, purpose, storage_key, mime_type, size_bytes, reserved_bytes, status, upload_expires_at, validated_at)
      values (${actors.reporter.id}, 'LOAN_RETURN', ${`${actors.reporter.id}/${crypto.randomUUID()}.jpg`}, 'image/jpeg', 1000, 1000,
        'VALIDATED', clock_timestamp() + interval '2 hours', clock_timestamp())
      returning id
    `)[0].id;
    try {
      const loan = await actorTransaction(actors.reporter, (tx) => createLoanRequest(tx, actors.reporter, {
        purpose: "Presentasi laporan selesai integration",
        needed_from: "2031-03-03T08:00:00+07:00",
        due_at: "2031-03-05T08:00:00+07:00",
        items: [{ equipment_type_id: projectorTypeId, quantity: 1 }],
      }, crypto.randomUUID()));
      const approved = await actorTransaction(actors.admin, (tx) => decideLoan(tx, actors.admin, loan.id, {
        decision: "APPROVE", expected_version: loan.version, asset_ids: [asset.id],
      }, crypto.randomUUID()));
      const report = { notes: "Proyektor dan kabel HDMI lengkap, berfungsi normal.", attachment_ids: [await photo()] };
      // Not before the items are handed over.
      await expect(actorTransaction(actors.reporter, (tx) => reportLoanReturn(tx, actors.reporter, loan.id, report, crypto.randomUUID())))
        .rejects.toMatchObject({ code: "INVALID_LOAN_STATE" });
      const onLoan = await actorTransaction(actors.admin, (tx) => checkoutLoan(tx, actors.admin, loan.id, { expected_version: approved.version }, crypto.randomUUID()));
      // Only the requester reports, and the database holds the same line.
      await expect(actorTransaction(actors.admin, (tx) => reportLoanReturn(tx, actors.admin, loan.id, report, crypto.randomUUID())))
        .rejects.toMatchObject({ code: "LOAN_FORBIDDEN" });
      await expect(actorTransaction(actors.technician, (tx) => tx`
        insert into app.loan_return_reports (loan_request_id, reported_by, notes) values (${loan.id}, ${actors.technician.id}, 'Bukan pemohon')
      `)).rejects.toThrow();

      const sent = await actorTransaction(actors.reporter, (tx) => reportLoanReturn(tx, actors.reporter, loan.id, report, crypto.randomUUID()));
      expect(sent.photo_count).toBe(1);
      const secondPhoto = await photo();
      await expect(actorTransaction(actors.reporter, (tx) => reportLoanReturn(tx, actors.reporter, loan.id, { ...report, attachment_ids: [secondPhoto] }, crypto.randomUUID())))
        .rejects.toMatchObject({ code: "RETURN_ALREADY_REPORTED" });

      // The loan stays with the Admin to receive; the Admin is told and sees the report with its photo.
      const adminView = await actorTransaction(actors.admin, (tx) => loanDetail(tx, loan.id));
      expect(adminView.loan.status).toBe("ON_LOAN");
      expect(adminView.returnReport).toMatchObject({ notes: report.notes });
      expect(adminView.returnPhotos.map((item) => item.id)).toEqual(report.attachment_ids);
      expect(adminView.events.map((event) => event.event_type)).toContain("RETURN_REPORTED");
      const told = await sql`
        select 1 from app.notifications where recipient_id = ${actors.admin.id} and event_key = ${`LOAN:RETURN_REPORTED:${loan.id}`}
      `;
      expect(told).toHaveLength(1);
      // Someone else's report and photos stay hidden from another reporter's view of the database.
      const hidden = await actorTransaction(actors.technician, (tx) => tx`select id from app.attachments where id = ${report.attachment_ids[0]}`);
      expect(hidden).toHaveLength(0);

      const returned = await actorTransaction(actors.admin, (tx) => returnLoan(tx, actors.admin, loan.id, {
        expected_version: onLoan.version, assets: [{ asset_id: asset.id, condition: "GOOD", notes: null }],
      }, crypto.randomUUID()));
      expect(returned.status).toBe("RETURNED");
    } finally {
      await sql`update app.equipment_assets set status = 'RETIRED', is_active = false where id = ${asset.id}`.catch(() => undefined);
    }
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
    expect(returned.issue_tickets.map((ticket) => ticket.ticket_number)).toEqual([
      expect.stringMatching(/^SIPEKA-[0-9]{4}-[0-9]{6}$/), expect.stringMatching(/^SIPEKA-[0-9]{4}-[0-9]{6}$/),
    ]);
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

  it("Admin mengembalikan aset hasil perbaikan ke layanan, sedangkan aset yang dialokasikan tidak dapat diubah", async () => {
    // The damaged return above left both fixture assets in MAINTENANCE with a linked repair ticket.
    const issues = await sql<Array<{ asset_id: string }>>`
      select asset_id from app.loan_issue_tickets where asset_id in ${sql(assetIds)}
    `;
    expect(issues.map((issue) => issue.asset_id).sort()).toEqual([...assetIds].sort());

    const restored = await actorTransaction(actors.admin, (tx) => changeEquipmentAssetStatus(tx, actors.admin, assetIds[0], {
      action: "MARK_AVAILABLE", condition: "GOOD", reason: "Lensa sudah diganti",
    }, crypto.randomUUID()));
    expect(restored).toMatchObject({ status: "AVAILABLE", condition: "GOOD" });

    const loan = await actorTransaction(actors.reporter, (tx) => createLoanRequest(tx, actors.reporter, {
      purpose: "Presentasi setelah perbaikan",
      needed_from: "2031-03-03T08:00:00+07:00",
      due_at: "2031-03-04T08:00:00+07:00",
      items: [{ equipment_type_id: projectorTypeId, quantity: 1 }],
    }, crypto.randomUUID()));
    const approved = await actorTransaction(actors.admin, (tx) => decideLoan(tx, actors.admin, loan.id, {
      decision: "APPROVE", expected_version: loan.version, asset_ids: [assetIds[0]],
    }, crypto.randomUUID()));
    await expect(actorTransaction(actors.admin, (tx) => changeEquipmentAssetStatus(tx, actors.admin, assetIds[0], {
      action: "RETIRE", reason: "Uji aset yang sedang dialokasikan",
    }, crypto.randomUUID()))).rejects.toMatchObject({ code: "ASSET_IN_USE" });
    await actorTransaction(actors.admin, (tx) => cancelLoan(tx, actors.admin, loan.id, {
      expected_version: approved.version, reason: "Pengujian selesai",
    }, crypto.randomUUID()));

    const retired = await actorTransaction(actors.admin, (tx) => changeEquipmentAssetStatus(tx, actors.admin, assetIds[1], {
      action: "RETIRE", reason: "Engsel tidak dapat diperbaiki",
    }, crypto.randomUUID()));
    expect(retired.status).toBe("RETIRED");
    const [row] = await sql<Array<{ is_active: boolean }>>`select is_active from app.equipment_assets where id = ${assetIds[1]}`;
    expect(row.is_active).toBe(false);
  });

  it("Admin dapat menonaktifkan jenis alat dan ruang booking walau kategori kerusakannya sudah nonaktif", async () => {
    const runId = crypto.randomUUID().slice(0, 8).toUpperCase();
    const [category] = await sql<Array<{ id: string }>>`
      insert into app.ticket_categories (code, name, service_domain_id)
      values (${`IT-DMG-${runId}`}, 'Kerusakan sementara integration', 'd0000000-0000-4000-8000-000000000001')
      returning id
    `;
    const [type] = await sql<Array<{ id: string }>>`
      insert into app.equipment_types (ticket_category_id, code, name, max_loan_days)
      values (${category.id}, ${`IT-TYPE-${runId}`}, 'Jenis sementara integration', 3)
      returning id
    `;
    await sql`update app.ticket_categories set is_active = false where id = ${category.id}`;

    const retiredType = await actorTransaction(actors.admin, (tx) => setEquipmentTypeActive(tx, actors.admin, type.id, {
      is_active: false, reason: "Jenis alat tidak lagi dipinjamkan",
    }, crypto.randomUUID()));
    expect(retiredType.is_active).toBe(false);

    const closedRoom = await actorTransaction(actors.admin, (tx) => setBookableResourceActive(tx, actors.admin, gkuResourceId, {
      is_active: false, reason: "Renovasi ruang",
    }, crypto.randomUUID()));
    expect(closedRoom.is_active).toBe(false);
    await actorTransaction(actors.admin, (tx) => setBookableResourceActive(tx, actors.admin, gkuResourceId, {
      is_active: true, reason: "Renovasi selesai",
    }, crypto.randomUUID()));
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

  it("pelapor dapat membatalkan laporan sampai ada pelaksana, sesudahnya hanya Koordinator", async () => {
    const technicianMaster = (await sql<Array<{ id: string }>>`select id from app.technicians where user_id = ${actors.technician.id}`)[0];
    const report = (title: string) => actorTransaction(actors.reporter, (tx) => createTicket(tx, actors.reporter, {
      room_id: tultRoomId, facility_id: null, title, description: "Uraian laporan untuk uji pembatalan oleh pelapor.",
      urgent_flag: false, attachment_ids: [],
    }, crypto.randomUUID()));
    const triage = (ticketId: string, version: number) => actorTransaction(actors.coordinator, (tx) => triageTicket(tx, actors.coordinator, ticketId, {
      action: "TRIAGE", category_id: electricalCategoryId, priority: "LOW", expected_version: version,
    }, crypto.randomUUID()));

    // Triaged but not yet assigned (PRD FR-014): the reporter may still withdraw it, and coordinators are told.
    const withdrawn = await report("Lampu koridor berkedip");
    const triaged = await triage(withdrawn.id, withdrawn.version);
    const cancelled = await actorTransaction(actors.reporter, (tx) => transitionTicket(tx, actors.reporter, withdrawn.id, {
      action: "CANCEL", reason: "Lampu sudah normal kembali", expected_version: triaged.version,
    }, crypto.randomUUID()));
    expect(cancelled.status).toBe("CANCELLED");
    const notice = await sql`
      select id from app.notifications where recipient_id = ${actors.coordinator.id} and ticket_id = ${withdrawn.id} and title like '%Dibatalkan'
    `;
    expect(notice).toHaveLength(1);

    // Once a handler is assigned, cancelling belongs to coordinators, in the application and in the database.
    // The reporter's page may still show the button, so the refusal says the report has moved on.
    const assignedTicket = await report("Stopkontak laboratorium rusak");
    const triagedAgain = await triage(assignedTicket.id, assignedTicket.version);
    const assigned = await actorTransaction(actors.coordinator, (tx) => assignTicket(tx, actors.coordinator, assignedTicket.id, {
      handler_type: "INTERNAL", internal_technician_id: technicianMaster.id, expected_version: triagedAgain.version,
    }, crypto.randomUUID()));
    await expect(actorTransaction(actors.reporter, (tx) => transitionTicket(tx, actors.reporter, assignedTicket.id, {
      action: "CANCEL", reason: "Tidak jadi diperbaiki", expected_version: triagedAgain.version,
    }, crypto.randomUUID()))).rejects.toMatchObject({ code: "INVALID_TICKET_STATE" });
    expect((await sql`select status from app.tickets where id = ${assignedTicket.id}`)[0].status).toBe(assigned.ticket_status);
    const direct = await actorTransaction(actors.reporter, (tx) => tx`
      update app.tickets set status = 'CANCELLED', terminal_reason = 'Langsung', terminated_at = clock_timestamp(), version = version + 1
      where id = ${assignedTicket.id}
      returning id
    `);
    expect(direct).toHaveLength(0);
  });

  it("Koordinator tidak mencatat pekerjaan teknisi internal, di aplikasi maupun database (PRD BR-011)", async () => {
    const technicians = await sql<Array<{ id: string; user_id: string }>>`
      select id, user_id from app.technicians where user_id in ${sql([actors.technician.id, actors.technician2.id])}
    `;
    const technicianOf = (userId: string) => technicians.find((item) => item.user_id === userId)!.id;
    const ticket = await actorTransaction(actors.reporter, (tx) => createTicket(tx, actors.reporter, {
      room_id: tultRoomId, facility_id: null, title: "Lampu laboratorium mati",
      description: "Dua lampu di laboratorium tidak menyala sejak kemarin.", urgent_flag: false, attachment_ids: [],
    }, crypto.randomUUID()));
    const triaged = await actorTransaction(actors.coordinator, (tx) => triageTicket(tx, actors.coordinator, ticket.id, {
      action: "TRIAGE", category_id: electricalCategoryId, priority: "MEDIUM", expected_version: ticket.version,
    }, crypto.randomUUID()));
    const assigned = await actorTransaction(actors.coordinator, (tx) => assignTicket(tx, actors.coordinator, ticket.id, {
      handler_type: "INTERNAL", internal_technician_id: technicianOf(actors.technician.id), expected_version: triaged.version,
    }, crypto.randomUUID()));

    // The application refuses with the reason; the database refuses a direct status change.
    await expect(actorTransaction(actors.coordinator, (tx) => transitionTicket(tx, actors.coordinator, ticket.id, {
      action: "START", expected_version: assigned.version,
    }, crypto.randomUUID()))).rejects.toMatchObject({ code: "INTERNAL_WORK_BY_TECHNICIAN" });
    await expect(actorTransaction(actors.coordinator, (tx) => tx`
      update app.tickets set status = 'IN_PROGRESS', version = version + 1 where id = ${ticket.id}
    `)).rejects.toMatchObject({ code: "42501" });

    // The assigned technician starts. Neither the coordinator nor another technician can log or resolve it.
    const started = await actorTransaction(actors.technician, (tx) => transitionTicket(tx, actors.technician, ticket.id, {
      action: "START", expected_version: assigned.version,
    }, crypto.randomUUID()));
    expect(started.status).toBe("IN_PROGRESS");
    await expect(actorTransaction(actors.coordinator, (tx) => addWorkLog(tx, actors.coordinator, ticket.id, {
      event_type: "PROGRESS", visibility: "PUBLIC", description: "Dicatat atas nama teknisi.",
      occurred_at: new Date().toISOString(), attachment_ids: [],
    }, crypto.randomUUID()))).rejects.toMatchObject({ code: "INTERNAL_WORK_BY_TECHNICIAN" });
    await expect(actorTransaction(actors.coordinator, (tx) => submitResolution(tx, actors.coordinator, ticket.id, {
      action_summary: "Lampu diganti", test_result: "Lampu menyala", no_photo_reason: "Pengujian integrasi",
      occurred_at: new Date().toISOString(), attachment_ids: [], expected_version: started.version,
    }, crypto.randomUUID()))).rejects.toMatchObject({ code: "INTERNAL_WORK_BY_TECHNICIAN" });
    const assignmentId = (await sql<Array<{ id: string }>>`
      select id from app.ticket_assignments where ticket_id = ${ticket.id} and status = 'ACTIVE'
    `)[0].id;
    for (const outsider of [actors.coordinator, actors.technician2]) {
      await expect(actorTransaction(outsider, (tx) => tx`
        insert into app.work_logs (assignment_id, recorded_by, event_type, visibility, description, occurred_at, performer_snapshot)
        values (${assignmentId}, ${outsider.id}, 'PROGRESS', 'PUBLIC', 'Bukan pelaksana aktif', clock_timestamp(), ${tx.json({ type: "INTERNAL" })})
      `)).rejects.toMatchObject({ code: "42501" });
    }
    const resolution = await actorTransaction(actors.technician, (tx) => submitResolution(tx, actors.technician, ticket.id, {
      action_summary: "Lampu diganti", test_result: "Lampu menyala", no_photo_reason: "Pengujian integrasi",
      occurred_at: new Date().toISOString(), attachment_ids: [], expected_version: started.version,
    }, crypto.randomUUID()));
    expect(resolution.ticket_status).toBe("RESOLVED");
  });

  it("Koordinator mencatat pekerjaan vendor dari mulai sampai hasilnya diterima", async () => {
    const vendorId = "60000000-0000-4000-8000-000000000001";
    const ticket = await actorTransaction(actors.reporter, (tx) => createTicket(tx, actors.reporter, {
      room_id: tultRoomId, facility_id: null, title: "Panel listrik berdengung",
      description: "Panel listrik di lantai dasar berdengung keras sejak pagi.", urgent_flag: false, attachment_ids: [],
    }, crypto.randomUUID()));
    const triaged = await actorTransaction(actors.coordinator, (tx) => triageTicket(tx, actors.coordinator, ticket.id, {
      action: "TRIAGE", category_id: electricalCategoryId, priority: "HIGH", expected_version: ticket.version,
    }, crypto.randomUUID()));
    const assigned = await actorTransaction(actors.coordinator, (tx) => assignTicket(tx, actors.coordinator, ticket.id, {
      handler_type: "EXTERNAL", vendor_id: vendorId, external_technician_id: null, expected_version: triaged.version,
    }, crypto.randomUUID()));

    // Vendors have no account, so the coordinator records their work.
    const started = await actorTransaction(actors.coordinator, (tx) => transitionTicket(tx, actors.coordinator, ticket.id, {
      action: "START", expected_version: assigned.version,
    }, crypto.randomUUID()));
    await actorTransaction(actors.coordinator, (tx) => addWorkLog(tx, actors.coordinator, ticket.id, {
      event_type: "INSPECTION", visibility: "PUBLIC", description: "Vendor memeriksa panel; kontaktor perlu diganti.",
      occurred_at: new Date().toISOString(), attachment_ids: [],
    }, crypto.randomUUID()));
    const waiting = await actorTransaction(actors.coordinator, (tx) => transitionTicket(tx, actors.coordinator, ticket.id, {
      action: "WAIT", reason_code: "VENDOR_SCHEDULE", description: "Vendor kembali besok membawa suku cadang.", expected_version: started.version,
    }, crypto.randomUUID()));
    const resumed = await actorTransaction(actors.coordinator, (tx) => transitionTicket(tx, actors.coordinator, ticket.id, {
      action: "RESUME", description: "Vendor datang membawa suku cadang.", expected_version: waiting.version,
    }, crypto.randomUUID()));
    const resolution = await actorTransaction(actors.coordinator, (tx) => submitResolution(tx, actors.coordinator, ticket.id, {
      action_summary: "Kontaktor panel diganti vendor", test_result: "Panel tidak berdengung lagi",
      no_photo_reason: "Pengujian integrasi", occurred_at: new Date().toISOString(), attachment_ids: [], expected_version: resumed.version,
    }, crypto.randomUUID()));
    const verified = await actorTransaction(actors.coordinator, (tx) => verifyResolution(tx, actors.coordinator, resolution.id, {
      decision: "ACCEPTED", notes: "Panel diperiksa ulang setelah penggantian.", verified_at: new Date().toISOString(), expected_version: resolution.version,
    }, crypto.randomUUID()));
    expect(verified.ticket_status).toBe("CLOSED");
  });

  it("dengan aturan verifikasi aktif, hasil vendor yang dicatat Koordinator diverifikasi Koordinator lain", async () => {
    const vendorId = "60000000-0000-4000-8000-000000000002";
    const enabled = await actorTransaction(actors.admin, (tx) => updateVerificationRule(tx, actors.admin, {
      separate_result_verifier: true, reason: "Pemeriksaan pekerjaan pihak ketiga",
    }, crypto.randomUUID()));
    expect(enabled.separate_result_verifier).toBe(true);
    expect(enabled.active_coordinators).toBeGreaterThanOrEqual(2);
    try {
      const audit = await sql<Array<{ safe_changes: { separate_result_verifier: boolean } }>>`
        select safe_changes from app.activity_logs where action = 'VERIFICATION_RULE_UPDATED' and actor_id = ${actors.admin.id}
        order by created_at desc limit 1
      `;
      expect(audit[0]?.safe_changes.separate_result_verifier).toBe(true);
      // Coordinators read the rule; only the Admin changes it.
      expect((await actorTransaction(actors.coordinator, (tx) => verificationRule(tx))).separate_result_verifier).toBe(true);
      await expect(actorTransaction(actors.coordinator, (tx) => tx`update app.service_settings set separate_result_verifier = false where id = 1 returning id`))
        .resolves.toHaveLength(0);

      const ticket = await actorTransaction(actors.reporter, (tx) => createTicket(tx, actors.reporter, {
        room_id: tultRoomId, facility_id: null, title: "Stop kontak gosong",
        description: "Stop kontak di dekat meja dosen gosong dan berbau.", urgent_flag: false, attachment_ids: [],
      }, crypto.randomUUID()));
      const triaged = await actorTransaction(actors.coordinator, (tx) => triageTicket(tx, actors.coordinator, ticket.id, {
        action: "TRIAGE", category_id: electricalCategoryId, priority: "HIGH", expected_version: ticket.version,
      }, crypto.randomUUID()));
      const assigned = await actorTransaction(actors.coordinator, (tx) => assignTicket(tx, actors.coordinator, ticket.id, {
        handler_type: "EXTERNAL", vendor_id: vendorId, external_technician_id: null, expected_version: triaged.version,
      }, crypto.randomUUID()));
      const started = await actorTransaction(actors.coordinator, (tx) => transitionTicket(tx, actors.coordinator, ticket.id, {
        action: "START", expected_version: assigned.version,
      }, crypto.randomUUID()));
      const resolution = await actorTransaction(actors.coordinator, (tx) => submitResolution(tx, actors.coordinator, ticket.id, {
        action_summary: "Vendor mengganti stop kontak", test_result: "Beban 1 kW stabil 30 menit",
        no_photo_reason: "Pengujian integrasi", occurred_at: new Date().toISOString(), attachment_ids: [], expected_version: started.version,
      }, crypto.randomUUID()));
      const notified = await sql`
        select 1 from app.notifications where recipient_id = ${actors.coordinator2.id} and event_key = ${`TICKET:RESOLUTION:${resolution.id}`}
      `;
      expect(notified).toHaveLength(1);

      const decision = { decision: "ACCEPTED" as const, notes: "Diperiksa ulang di lokasi.", verified_at: new Date().toISOString(), expected_version: resolution.version };
      await expect(actorTransaction(actors.coordinator, (tx) => verifyResolution(tx, actors.coordinator, resolution.id, decision, crypto.randomUUID())))
        .rejects.toMatchObject({ status: 403, code: "SEPARATE_VERIFIER_REQUIRED" });
      // The database holds the same line when the application check is bypassed.
      await expect(actorTransaction(actors.coordinator, (tx) => tx`
        insert into app.verifications (resolution_id, verified_by, decision, notes, verified_at)
        values (${resolution.id}, ${actors.coordinator.id}, 'ACCEPTED', 'Langsung ke database', clock_timestamp())
      `)).rejects.toMatchObject({ code: "42501" });

      const verified = await actorTransaction(actors.coordinator2, (tx) => verifyResolution(tx, actors.coordinator2, resolution.id, decision, crypto.randomUUID()));
      expect(verified.ticket_status).toBe("CLOSED");
    } finally {
      await actorTransaction(actors.admin, (tx) => updateVerificationRule(tx, actors.admin, {
        separate_result_verifier: false, reason: "Kembali ke bawaan setelah pengujian",
      }, crypto.randomUUID()));
    }
  });

  it("pilihan teknisi untuk Koordinator mengikuti aturan penugasan database, termasuk kategori tanpa cakupan gedung", async () => {
    const officer = (await sql<Array<{ id: string }>>`select id from app.technicians where user_id = ${actors.technician2.id}`)[0].id;
    await sql`
      insert into app.technician_ticket_categories (technician_id, ticket_category_id)
      values (${officer}, ${lmsCategoryId}), (${officer}, ${wifiCategoryId})
      on conflict do nothing
    `;
    try {
      const options = (buildingId: string, ticketCategoryId: string) => actorTransaction(actors.coordinator, (tx) => technicianOptions(tx, { buildingId, ticketCategoryId }))
        .then((rows) => rows.map((row) => row.id));
      // The officer works in TULT only. LMS is not handled per building, so GKU still lists them; Wi-Fi is.
      expect(await options(gkuBuildingId, lmsCategoryId)).toContain(officer);
      expect(await options(gkuBuildingId, wifiCategoryId)).not.toContain(officer);
      expect(await options(tultBuildingId, wifiCategoryId)).toContain(officer);

      // The database accepts the LMS assignment the list offers.
      const request = await actorTransaction(actors.reporter, (tx) => createHelpdeskTicket(tx, actors.reporter, {
        category_id: lmsCategoryId, room_id: gkuRoomId, title: "Kuis LMS tidak bisa dibuka",
        description: "Halaman kuis LMS berhenti memuat saat dibuka dari ruang kelas.", urgent_flag: false, attachment_ids: [],
      }, crypto.randomUUID()));
      const triaged = await actorTransaction(actors.coordinator, (tx) => triageTicket(tx, actors.coordinator, request.id, {
        action: "TRIAGE", category_id: lmsCategoryId, priority: "MEDIUM", expected_version: request.version,
      }, crypto.randomUUID()));
      const assigned = await actorTransaction(actors.coordinator, (tx) => assignTicket(tx, actors.coordinator, request.id, {
        handler_type: "INTERNAL", internal_technician_id: officer, expected_version: triaged.version,
      }, crypto.randomUUID()));
      expect(assigned.ticket_status).toBe("ASSIGNED");
    } finally {
      await sql`
        delete from app.technician_ticket_categories
        where technician_id = ${officer} and ticket_category_id in ${sql([lmsCategoryId, wifiCategoryId])}
      `.catch(() => undefined);
    }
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

  it("job housekeeping menutup booking yang terlewat atas nama Sistem", async () => {
    const runId = crypto.randomUUID().slice(0, 8).toUpperCase();
    const rooms = await sql<Array<{ id: string }>>`
      insert into app.rooms (building_id, code, name)
      values ('10000000-0000-4000-8000-000000000004', ${`GKU-HK-${runId}`}, 'Ruang housekeeping integration')
      returning id
    `;
    const resources = await sql<Array<{ id: string }>>`
      insert into app.bookable_resources (room_id, code, name, resource_type, capacity)
      values (${rooms[0].id}, ${`BOOK-HK-${runId}`}, 'Ruang housekeeping integration', 'ROOM', 20)
      returning id
    `;
    const resourceId = resources[0].id;
    await sql`
      insert into app.resource_availability_rules (resource_id, day_of_week, opens_at, closes_at)
      select ${resourceId}, day_number, time '07:00', time '21:00' from generate_series(1, 6) day_number
    `;
    const book = (day: string) => actorTransaction(actors.reporter, (tx) => createBooking(tx, actors.reporter, {
      resource_id: resourceId,
      purpose: "Booking housekeeping integration",
      participant_count: 5,
      starts_at: `${day}T09:00:00+07:00`,
      ends_at: `${day}T10:00:00+07:00`,
    }, crypto.randomUUID()));
    const pending = await book("2037-03-02");
    const approvedRequest = await book("2037-03-03");
    await actorTransaction(actors.admin, (tx) => decideBooking(tx, actors.admin, approvedRequest.id, {
      decision: "APPROVE", expected_version: approvedRequest.version,
    }, crypto.randomUUID()));
    const checkedIn = await sql<Array<{ id: string }>>`
      insert into app.bookings
        (resource_id, requester_id, purpose, participant_count, starts_at, ends_at, status, decided_by, decided_at, checked_in_at)
      values (${resourceId}, ${actors.reporter.id}, 'Booking housekeeping integration', 5,
        '2037-03-04T09:00:00+07:00', '2037-03-04T10:00:00+07:00', 'CHECKED_IN', ${actors.admin.id}, clock_timestamp(), clock_timestamp())
      returning id
    `;
    const untouched = await book("2037-03-09");

    await sql.begin((tx) => closeStaleBookings(tx, new Date("2037-03-05T00:00:00+07:00"), crypto.randomUUID()));

    const rows = await sql<Array<{ id: string; status: string; completed_at: Date | null; ends_at: Date }>>`
      select id, status, completed_at, ends_at from app.bookings
      where id in ${sql([pending.id, approvedRequest.id, checkedIn[0].id, untouched.id])}
    `;
    const statusOf = (id: string) => rows.find((row) => row.id === id)?.status;
    expect(statusOf(pending.id)).toBe("EXPIRED");
    expect(statusOf(approvedRequest.id)).toBe("NO_SHOW");
    expect(statusOf(checkedIn[0].id)).toBe("COMPLETED");
    expect(statusOf(untouched.id)).toBe("PENDING_APPROVAL");
    const completed = rows.find((row) => row.id === checkedIn[0].id)!;
    expect(completed.completed_at?.getTime()).toBe(completed.ends_at.getTime());

    const history = await sql<Array<{ changed_by: string | null }>>`
      select changed_by from app.booking_histories where booking_id = ${pending.id} and to_status = 'EXPIRED'
    `;
    expect(history).toEqual([{ changed_by: null }]);
    const notices = await sql`
      select id from app.notifications
      where recipient_id = ${actors.reporter.id} and event_key = ${`BOOKING:EXPIRED:${pending.id}`}
    `;
    expect(notices).toHaveLength(1);

    // Only the job may expire a request; people reject or cancel it instead.
    await expect(actorTransaction(actors.admin, (tx) => tx`
      update app.bookings set status = 'EXPIRED', version = version + 1 where id = ${untouched.id}
    `)).rejects.toThrow(/Only automation can expire bookings/);
  });

  it("job housekeeping melepas aset dari peminjaman yang tidak diambil", async () => {
    const assets = await sql<Array<{ id: string }>>`
      insert into app.equipment_assets (equipment_type_id, home_room_id, asset_code, name, condition)
      values (${projectorTypeId}, ${tultRoomId}, ${`PRJ-HK-${crypto.randomUUID().slice(0, 8)}`.toUpperCase()}, 'Proyektor housekeeping', 'GOOD')
      returning id
    `;
    assetIds.push(assets[0].id);
    const request = () => actorTransaction(actors.reporter, (tx) => createLoanRequest(tx, actors.reporter, {
      purpose: "Peminjaman housekeeping integration",
      needed_from: "2032-01-05T08:00:00+07:00",
      due_at: "2032-01-06T08:00:00+07:00",
      items: [{ equipment_type_id: projectorTypeId, quantity: 1 }],
    }, crypto.randomUUID()));
    const unclaimed = await request();
    await actorTransaction(actors.admin, (tx) => decideLoan(tx, actors.admin, unclaimed.id, {
      decision: "APPROVE", expected_version: unclaimed.version, asset_ids: [assets[0].id],
    }, crypto.randomUUID()));
    const pending = await request();

    await sql.begin((tx) => closeStaleLoans(tx, new Date("2032-01-07T00:00:00+07:00"), crypto.randomUUID()));

    const loans = await sql<Array<{ id: string; status: string }>>`
      select id, status from app.loan_requests where id in ${sql([unclaimed.id, pending.id])}
    `;
    expect(loans.map((loan) => loan.status)).toEqual(["EXPIRED", "EXPIRED"]);
    const [asset] = await sql<Array<{ status: string }>>`select status from app.equipment_assets where id = ${assets[0].id}`;
    expect(asset.status).toBe("AVAILABLE");
    const [allocation] = await sql<Array<{ status: string }>>`
      select status from app.loan_allocations where loan_request_id = ${unclaimed.id}
    `;
    expect(allocation.status).toBe("CANCELLED");
    const events = await sql<Array<{ actor_id: string | null }>>`
      select actor_id from app.loan_events where loan_request_id = ${unclaimed.id} and event_type = 'EXPIRED'
    `;
    expect(events).toEqual([{ actor_id: null }]);
    const adminNotices = await sql`
      select id from app.notifications where recipient_id = ${actors.admin.id} and event_key = ${`LOAN:EXPIRED:${unclaimed.id}`}
    `;
    expect(adminNotices).toHaveLength(1);
  });

  it("pembersihan lampiran mengakhiri unggahan terbengkalai dan tidak memilih ulang objek yang sudah dihapus", async () => {
    const prefix = `${actors.reporter.id}/housekeeping-${crypto.randomUUID()}`;
    const inserted = await sql<Array<{ id: string; storage_key: string }>>`
      insert into app.attachments
        (uploaded_by, purpose, storage_key, mime_type, size_bytes, reserved_bytes, status, created_at, upload_expires_at, validated_at)
      values
        (${actors.reporter.id}, 'REPORT', ${`${prefix}/pending.jpg`}, 'image/jpeg', 100, 100, 'PENDING',
         clock_timestamp() - interval '3 hours', clock_timestamp() - interval '2 hours', null),
        (${actors.reporter.id}, 'REPORT', ${`${prefix}/unused.jpg`}, 'image/jpeg', 100, 100, 'VALIDATED',
         clock_timestamp() - interval '2 days', clock_timestamp() - interval '2 days' + interval '15 minutes',
         clock_timestamp() - interval '2 days')
      returning id, storage_key
    `;
    const ids = inserted.map((row) => row.id);
    const removeCalls: string[][] = [];
    const remover = async (_bucket: string, keys: string[]) => { removeCalls.push(keys); return true; };

    await sql.begin((tx) => cleanupAttachments(tx, remover, { limit: 1000 }));
    const rows = await sql<Array<{ status: string; storage_removed_at: Date | null }>>`
      select status, storage_removed_at from app.attachments where id in ${sql(ids)}
    `;
    expect(rows.every((row) => row.status === "EXPIRED" && row.storage_removed_at !== null)).toBe(true);
    expect(removeCalls.flat()).toEqual(expect.arrayContaining(inserted.map((row) => row.storage_key)));

    removeCalls.length = 0;
    await sql.begin((tx) => cleanupAttachments(tx, remover, { limit: 1000 }));
    expect(removeCalls.flat().filter((key) => key.startsWith(prefix))).toEqual([]);
  });

  it("retensi menghapus data teknis kedaluwarsa dan notifikasi lama yang sudah dibaca saja", async () => {
    const key = crypto.randomUUID();
    await sql`
      insert into app.idempotency_keys (actor_id, key, operation, request_hash, response_status, response_data, created_at, expires_at)
      values (${actors.reporter.id}, ${key}, 'housekeeping-test', ${"a".repeat(64)}, 200, '{}'::jsonb,
        clock_timestamp() - interval '2 days', clock_timestamp() - interval '1 day')
    `;
    const notifications = await sql<Array<{ id: string; is_read: boolean }>>`
      insert into app.notifications
        (recipient_id, type, resource_type, resource_id, event_key, title, body, action_url, is_read, read_at, created_at)
      values
        (${actors.reporter.id}, 'LOAN_UPDATE', 'LOAN', ${crypto.randomUUID()}, ${`RETENTION:read:${key}`},
         'Uji retensi', 'Sudah dibaca lama.', '/app/loans', true, clock_timestamp() - interval '200 days', clock_timestamp() - interval '201 days'),
        (${actors.reporter.id}, 'LOAN_UPDATE', 'LOAN', ${crypto.randomUUID()}, ${`RETENTION:unread:${key}`},
         'Uji retensi', 'Belum dibaca.', '/app/loans', false, null, clock_timestamp() - interval '201 days')
      returning id, is_read
    `;

    await sql.begin((tx) => pruneExpiredRecords(tx, new Date()));

    const keys = await sql`select key from app.idempotency_keys where key = ${key}`;
    expect(keys).toHaveLength(0);
    const remaining = await sql<Array<{ id: string }>>`
      select id from app.notifications where id in ${sql(notifications.map((row) => row.id))}
    `;
    expect(remaining.map((row) => row.id)).toEqual([notifications.find((row) => !row.is_read)!.id]);
    await sql`delete from app.notifications where id = ${remaining[0].id}`;
  });

  it("analitik dashboard dapat dibaca Koordinator dan Admin melalui RLS", async () => {
    const now = new Date();
    const tickets = await actorTransaction(actors.coordinator, (tx) => ticketAnalytics(tx, 30, now));
    expect(tickets.daily).toHaveLength(30);
    expect(tickets.received).toBeGreaterThan(0);
    expect(tickets.backlog.every((item) => item.value > 0)).toBe(true);
    expect(tickets.technicianLoad.every((row) => row.active >= row.waiting)).toBe(true);

    const services = await actorTransaction(actors.admin, (tx) => serviceAnalytics(tx, 7, now));
    expect(services.daily).toHaveLength(7);
    expect(services.bookings.submitted).toBeGreaterThan(0);
    expect(services.assets.map((item) => item.label)).toEqual(["AVAILABLE", "RESERVED", "ON_LOAN", "MAINTENANCE"]);
    expect(services.approvalRate === null || (services.approvalRate >= 0 && services.approvalRate <= 1)).toBe(true);
  });

  it("pemohon checkout dari ruang yang sedang digunakan, dan booking langsung selesai", async () => {
    // A random far-future Monday, so runs never collide; inserted as already checked in.
    const monday = addCalendarDays("2040-01-02", 7 * Math.floor(Math.random() * 2000));
    const insertBooking = async (status: "APPROVED" | "CHECKED_IN", hour: string) => (await sql<Array<{ id: string; version: number }>>`
      insert into app.bookings (resource_id, requester_id, purpose, participant_count, starts_at, ends_at, status, decided_by, decided_at, checked_in_at)
      values (${gkuResourceId}, ${actors.reporter.id}, 'Checkout integration', 10, ${`${monday}T${hour}:00:00+07:00`}, ${`${monday}T${hour}:59:00+07:00`},
        ${status}, ${actors.admin.id}, clock_timestamp(), ${status === "CHECKED_IN" ? sql`clock_timestamp()` : null})
      returning id, version
    `)[0];
    const inUse = await insertBooking("CHECKED_IN", "09");
    const notYet = await insertBooking("APPROVED", "11");
    const input = { room_tidy: true as const, devices_off: true as const, nothing_left: true as const, notes: "Spidol papan tulis habis." };

    await expect(actorTransaction(actors.reporter, (tx) => checkOutBooking(tx, actors.reporter, notYet.id, { ...input, expected_version: notYet.version }, crypto.randomUUID())))
      .rejects.toMatchObject({ code: "INVALID_BOOKING_STATE" });
    await expect(actorTransaction(actors.technician, (tx) => checkOutBooking(tx, actors.technician, inUse.id, { ...input, expected_version: inUse.version }, crypto.randomUUID())))
      .rejects.toMatchObject({ status: 404 });

    const done = await actorTransaction(actors.reporter, (tx) => checkOutBooking(tx, actors.reporter, inUse.id, { ...input, expected_version: inUse.version }, crypto.randomUUID()));
    expect(done.status).toBe("COMPLETED");
    const detail = await actorTransaction(actors.admin, (tx) => bookingDetail(tx, inUse.id));
    expect(detail.booking.status).toBe("COMPLETED");
    expect(detail.booking.completed_at).not.toBeNull();
    expect(String(detail.history.at(-1)?.reason)).toContain("Catatan: Spidol papan tulis habis.");
    const told = await sql`select 1 from app.notifications where recipient_id = ${actors.admin.id} and event_key = ${`BOOKING:CHECKED_OUT:${inUse.id}`}`;
    expect(told).toHaveLength(1);
    await expect(actorTransaction(actors.reporter, (tx) => checkOutBooking(tx, actors.reporter, inUse.id, { ...input, expected_version: done.version }, crypto.randomUUID())))
      .rejects.toMatchObject({ code: "INVALID_BOOKING_STATE" });
    // The database lets a reporter close only their own booking in use, not someone else's.
    const other = await insertBooking("CHECKED_IN", "13");
    await expect(actorTransaction(actors.technician, (tx) => tx`
      update app.bookings set status = 'COMPLETED', completed_at = clock_timestamp(), version = version + 1 where id = ${other.id}
    `)).resolves.toHaveLength(0);
  });

  it("ketersediaan ruang menyebut alasan bila ruang tidak dapat dibooking", async () => {
    // Ruang Kegiatan GKU: Senin–Sabtu 07.00–21.00, 30–240 menit. A random far-future week per run,
    // so a run never meets the booking and closure an earlier run left behind.
    const monday = addCalendarDays("2038-06-07", 7 * Math.floor(Math.random() * 2000));
    expect(calendarWeekday(monday)).toBe(1);
    const sunday = addCalendarDays(monday, -1);
    const tuesday = addCalendarDays(monday, 1);
    const wednesday = addCalendarDays(monday, 2);
    const at = (day: string, time: string) => `${day}T${time}:00+07:00`;
    const check = async (startsAt: string, endsAt: string) => {
      const rows = await actorTransaction(actors.reporter, (tx) => listBookableResources(tx, { startsAt, endsAt }));
      return rows.find((row) => row.id === gkuResourceId) as Record<string, unknown>;
    };
    const fits = await check(at(monday, "09:00"), at(monday, "11:00"));
    expect(fits).toMatchObject({ available: true, unavailable_reason: null });
    expect(await check(at(monday, "09:00"), at(monday, "14:00"))).toMatchObject({ available: false, unavailable_reason: "DURATION" });
    expect(await check(at(monday, "23:00"), at(tuesday, "01:00"))).toMatchObject({ unavailable_reason: "MULTI_DAY" });
    expect(await check(at(sunday, "09:00"), at(sunday, "10:00"))).toMatchObject({ unavailable_reason: "CLOSED_DAY", day_of_week: 0 });
    expect(await check(at(monday, "20:00"), at(monday, "22:00")))
      .toMatchObject({ unavailable_reason: "OUTSIDE_HOURS", day_opens_at: "07:00", day_closes_at: "21:00" });

    const booking = await actorTransaction(actors.reporter, (tx) => createBooking(tx, actors.reporter, {
      resource_id: gkuResourceId, purpose: "Rapat alasan ketersediaan", participant_count: 10,
      starts_at: at(tuesday, "09:00"), ends_at: at(tuesday, "11:00"),
    }, crypto.randomUUID()));
    // A request still waiting does not block the room; an approved one does.
    expect(await check(at(tuesday, "10:00"), at(tuesday, "12:00"))).toMatchObject({ available: true });
    await actorTransaction(actors.admin, (tx) => decideBooking(tx, actors.admin, booking.id, {
      decision: "APPROVE", expected_version: booking.version, reason: null,
    }, crypto.randomUUID()));
    expect(await check(at(tuesday, "10:00"), at(tuesday, "12:00"))).toMatchObject({ unavailable_reason: "BOOKED" });

    await actorTransaction(actors.admin, (tx) => createResourceBlackout(tx, actors.admin, gkuResourceId, {
      starts_at: at(wednesday, "08:00"), ends_at: at(wednesday, "12:00"), reason: "Ujian akhir semester", resolve_conflicts: false,
    }, crypto.randomUUID()));
    expect(await check(at(wednesday, "09:00"), at(wednesday, "10:00"))).toMatchObject({ unavailable_reason: "BLACKOUT" });
    // Without a requested time there is nothing to explain.
    expect(await actorTransaction(actors.reporter, (tx) => listBookableResources(tx)).then((rows) => rows.find((row) => row.id === gkuResourceId)))
      .toMatchObject({ available: null, unavailable_reason: null });
  });

  it("jadwal ruang menampilkan rentang waktu terisi tanpa membuka detail booking orang lain", async () => {
    const booking = await actorTransaction(actors.reporter, (tx) => createBooking(tx, actors.reporter, {
      resource_id: gkuResourceId,
      purpose: "Rapat jadwal integration",
      participant_count: 8,
      starts_at: "2036-03-11T13:00:00+07:00",
      ends_at: "2036-03-11T15:00:00+07:00",
    }, crypto.randomUUID()));
    await sql`
      insert into app.resource_blackouts (resource_id, starts_at, ends_at, reason, created_by)
      values (${gkuResourceId}, '2036-03-12T07:00:00+07:00', '2036-03-12T12:00:00+07:00', 'Perawatan pendingin ruangan', ${actors.admin.id})
    `;

    const own = await actorTransaction(actors.reporter, (tx) => resourceWeekSchedule(tx, gkuResourceId, "2036-03-10"));
    expect(own.rules.length).toBeGreaterThan(0);
    expect(own.slots).toContainEqual(expect.objectContaining({ kind: "PENDING", is_mine: true, note: null }));
    expect(own.slots).toContainEqual(expect.objectContaining({ kind: "BLACKOUT", note: "Perawatan pendingin ruangan" }));

    const other = await actorTransaction(actors.technician, (tx) => resourceWeekSchedule(tx, gkuResourceId, "2036-03-10"));
    const pending = other.slots.find((slot) => slot.kind === "PENDING" && slot.starts_at.getTime() === Date.parse("2036-03-11T13:00:00+07:00"));
    expect(pending).toMatchObject({ is_mine: false, note: null });
    expect(Object.keys(pending!).sort()).toEqual(["ends_at", "is_mine", "kind", "note", "starts_at"]);
    const hidden = await actorTransaction(actors.technician, (tx) => tx`select id from app.bookings where id = ${booking.id}`);
    expect(hidden).toHaveLength(0);

    await expect(actorTransaction(actors.reporter, (tx) => tx`
      select * from app.resource_schedule(${gkuResourceId}, '2036-01-01T00:00:00Z', '2036-06-01T00:00:00Z')
    `)).rejects.toThrow(/between 0 and 31 days/);
  });

  it("target waktu mengikuti prioritas dan filter daftar menemukan laporan yang melewati target", async () => {
    const runId = crypto.randomUUID().slice(0, 8);
    const insert = (title: string, priority: string, hoursAgo: number) => sql<Array<{ id: string }>>`
      insert into app.tickets (reporter_id, room_id, category_id, title, description, priority, status, location_snapshot, submitted_at)
      values (${actors.reporter.id}, ${tultRoomId}, ${electricalCategoryId}, ${`${title} ${runId}`},
        'Uraian laporan untuk pengujian target waktu.', ${priority}, 'TRIAGED', ${sql.json({ room: { name: "TULT" } })},
        clock_timestamp() - ${hoursAgo} * interval '1 hour')
      returning id
    `;
    const [overdue] = await insert("Kritis terlambat", "CRITICAL", 5);
    const [dueSoon] = await insert("Kritis hampir batas", "CRITICAL", 3.5);
    const [onTrack] = await insert("Kritis baru", "CRITICAL", 0.5);

    const page = { page: 1, page_size: 100, offset: 0 };
    const titles = async (target: "OVERDUE" | "DUE_SOON") => {
      const list = await actorTransaction(actors.coordinator, (tx) => listTickets(tx, "FACILITY", parseTicketFilters({ q: runId, target }), page));
      return list.items.map((item) => item.id);
    };
    expect(await titles("OVERDUE")).toEqual([overdue.id]);
    expect(await titles("DUE_SOON")).toEqual([dueSoon.id]);

    const sorted = await actorTransaction(actors.coordinator, (tx) => listTickets(tx, "FACILITY", parseTicketFilters({ q: runId, sort: "target" }), page));
    expect(sorted.items.map((item) => item.id)).toEqual([overdue.id, dueSoon.id, onTrack.id]);
    const target = sorted.items[0].target_at!.getTime() - (await sql<Array<{ submitted_at: Date }>>`select submitted_at from app.tickets where id = ${overdue.id}`)[0].submitted_at.getTime();
    expect(target).toBe(4 * 3_600_000);

    const otherBuilding = await actorTransaction(actors.coordinator, (tx) => listTickets(tx, "FACILITY", parseTicketFilters({ q: runId, building: "10000000-0000-4000-8000-000000000004" }), page));
    expect(otherBuilding.items).toEqual([]);
    const invalid = parseTicketFilters({ q: runId, status: "BOGUS", from: "kemarin", sort: "random" });
    expect(invalid).toMatchObject({ status: undefined, from: undefined, sort: "newest" });

    // The Admin changes the targets. Existing deadlines stay put (PRD FR-021, BR-023); new tickets use the new rule.
    const updated = await actorTransaction(actors.admin, (tx) => updatePriorityTargets(tx, actors.admin, {
      targets: [
        { priority: "CRITICAL", target_hours: 6, target_working_days: null },
        { priority: "HIGH", target_hours: 8, target_working_days: null },
        { priority: "MEDIUM", target_hours: null, target_working_days: 3 },
        { priority: "LOW", target_hours: null, target_working_days: 7 },
      ],
    }, crypto.randomUUID()));
    expect(updated.find((item) => item.priority === "HIGH")).toMatchObject({ target_hours: 8, target_working_days: null });
    const kept = await sql<Array<{ submitted_at: Date; target_due_at: Date; target_basis: string }>>`select submitted_at, target_due_at, target_basis from app.tickets where id = ${overdue.id}`;
    expect(kept[0].target_due_at.getTime() - kept[0].submitted_at.getTime()).toBe(4 * 3_600_000);
    expect(kept[0].target_basis).toBe("4 jam");
    const [fresh] = await insert("Kritis setelah aturan baru", "CRITICAL", 0);
    const freshRow = await sql<Array<{ submitted_at: Date; target_due_at: Date }>>`select submitted_at, target_due_at from app.tickets where id = ${fresh.id}`;
    expect(freshRow[0].target_due_at.getTime() - freshRow[0].submitted_at.getTime()).toBe(6 * 3_600_000);

    // A coordinator may move one deadline, with a reason that reaches the reporter.
    const current = await sql<Array<{ version: number }>>`select version from app.tickets where id = ${dueSoon.id}`;
    const newDue = new Date(Date.now() + 2 * 86_400_000);
    const revised = await actorTransaction(actors.coordinator, (tx) => reviseTicketTarget(tx, actors.coordinator, dueSoon.id, {
      target_due_at: newDue.toISOString(), reason: "Menunggu suku cadang dari vendor", expected_version: current[0].version,
    }, crypto.randomUUID()));
    expect(revised.target_due_at.getTime()).toBe(newDue.getTime());
    const [revisedRow] = await sql<Array<{ target_basis: string }>>`select target_basis from app.tickets where id = ${dueSoon.id}`;
    expect(revisedRow.target_basis).toBe("Direvisi Koordinator");
    const notice = await sql`select id from app.notifications where recipient_id = ${actors.reporter.id} and ticket_id = ${dueSoon.id} and title like 'Target penyelesaian%'`;
    expect(notice).toHaveLength(1);
    await expect(actorTransaction(actors.coordinator, (tx) => reviseTicketTarget(tx, actors.coordinator, onTrack.id, {
      target_due_at: "2000-01-01T00:00:00Z", reason: "Tanggal tidak masuk akal", expected_version: 1,
    }, crypto.randomUUID()))).rejects.toMatchObject({ code: "INVALID_TARGET" });
    const coordinatorUpdate = await actorTransaction(actors.coordinator, (tx) => tx`
      update app.priority_targets set target_hours = 1, target_working_days = null, updated_by = ${actors.coordinator.id} where priority = 'LOW' returning priority
    `);
    expect(coordinatorUpdate).toHaveLength(0);
    await sql`update app.priority_targets set target_hours = null, target_working_days = 1 where priority = 'HIGH'`;
    await sql`update app.priority_targets set target_hours = 4 where priority = 'CRITICAL'`;
  });

  it("hari libur yang dicatat Admin dilewati target hari kerja yang dihitung setelahnya", async () => {
    // A Friday about 200 days back and the Monday after it: an Admin entering a holiday late, for reports
    // filed before it and triaged after. Old dates keep these test reports off the top of "newest" lists.
    const { today } = holidayWindow();
    const earlier = addCalendarDays(today, -200);
    const friday = addCalendarDays(earlier, -((calendarWeekday(earlier) - 5 + 7) % 7));
    const monday = addCalendarDays(friday, 3);
    const upcoming = addCalendarDays(today, 150);
    const fridayTen = `${friday}T10:00:00+07:00`;
    const dueAt = async (days: number) => (await sql<Array<{ due: Date }>>`select app.add_working_days(${fridayTen}::timestamptz, ${days}) as due`)[0].due;
    const runId = crypto.randomUUID().slice(0, 8);
    const insertHigh = async (title: string) => (await sql<Array<{ id: string; target_due_at: Date; target_basis: string }>>`
      insert into app.tickets (reporter_id, room_id, category_id, title, description, priority, status, location_snapshot, submitted_at)
      values (${actors.reporter.id}, ${tultRoomId}, ${electricalCategoryId}, ${`${title} ${runId}`},
        'Uraian laporan untuk pengujian hari libur.', 'HIGH', 'TRIAGED', ${sql.json({ room: { name: "TULT" } })}, ${fridayTen})
      returning id, target_due_at, target_basis
    `)[0];
    await sql`update app.priority_targets set target_hours = null, target_working_days = 1 where priority = 'HIGH'`;

    try {
      expect((await dueAt(1)).toISOString()).toBe(new Date(`${monday}T10:00:00+07:00`).toISOString());
      const before = await insertHigh("Laporan sebelum hari libur");
      expect(before.target_due_at.toISOString()).toBe(new Date(`${monday}T10:00:00+07:00`).toISOString());

      // Only an Admin records a holiday, and each date once.
      await expect(actorTransaction(actors.coordinator, (tx) => addServiceHoliday(tx, actors.coordinator, {
        holiday_date: monday, name: "Libur uji koordinator",
      }, crypto.randomUUID()))).rejects.toThrow(/row-level security/);
      const requestId = crypto.randomUUID();
      const added = await actorTransaction(actors.admin, (tx) => addServiceHoliday(tx, actors.admin, { holiday_date: monday, name: "Cuti bersama uji" }, requestId));
      expect(added).toEqual({ holiday_date: monday, name: "Cuti bersama uji" });
      await expect(actorTransaction(actors.admin, (tx) => addServiceHoliday(tx, actors.admin, {
        holiday_date: monday, name: "Cuti bersama kedua",
      }, crypto.randomUUID()))).rejects.toMatchObject({ code: "SERVICE_HOLIDAY_EXISTS" });
      await expect(actorTransaction(actors.admin, (tx) => addServiceHoliday(tx, actors.admin, {
        holiday_date: addCalendarDays(holidayWindow().today, 731), name: "Tahun salah ketik",
      }, crypto.randomUUID()))).rejects.toMatchObject({ code: "HOLIDAY_OUT_OF_RANGE" });
      const audit = await sql`select resource_id, safe_changes from app.activity_logs where action = 'SERVICE_HOLIDAY_ADDED' and request_id = ${requestId}`;
      expect(audit).toEqual([{ resource_id: monday, safe_changes: { holiday_date: monday, name: "Cuti bersama uji" } }]);
      const seen = await actorTransaction(actors.coordinator, (tx) => listServiceHolidays(tx, friday));
      expect(seen).toContainEqual({ holiday_date: monday, name: "Cuti bersama uji" });

      // Working days now skip Monday. The earlier ticket keeps its due time (PRD BR-023); a new one gets Tuesday.
      expect((await dueAt(1)).toISOString()).toBe(new Date(`${addCalendarDays(monday, 1)}T10:00:00+07:00`).toISOString());
      expect((await dueAt(3)).toISOString()).toBe(new Date(`${addCalendarDays(monday, 3)}T10:00:00+07:00`).toISOString());
      const kept = await sql<Array<{ target_due_at: Date }>>`select target_due_at from app.tickets where id = ${before.id}`;
      expect(kept[0].target_due_at.toISOString()).toBe(before.target_due_at.toISOString());
      const after = await insertHigh("Laporan setelah hari libur");
      expect(after.target_due_at.toISOString()).toBe(new Date(`${addCalendarDays(monday, 1)}T10:00:00+07:00`).toISOString());
      expect(after.target_basis).toBe("1 hari kerja");

      // A holiday that has passed stays as history; an upcoming one entered by mistake can be removed.
      await expect(actorTransaction(actors.admin, (tx) => removeServiceHoliday(tx, actors.admin, monday, crypto.randomUUID())))
        .rejects.toMatchObject({ code: "SERVICE_HOLIDAY_PASSED" });
      await actorTransaction(actors.admin, (tx) => addServiceHoliday(tx, actors.admin, { holiday_date: upcoming, name: "Libur kampus uji" }, crypto.randomUUID()));
      const removeRequest = crypto.randomUUID();
      const removed = await actorTransaction(actors.admin, (tx) => removeServiceHoliday(tx, actors.admin, upcoming, removeRequest));
      expect(removed).toEqual({ holiday_date: upcoming, name: "Libur kampus uji" });
      await expect(actorTransaction(actors.admin, (tx) => removeServiceHoliday(tx, actors.admin, upcoming, crypto.randomUUID())))
        .rejects.toMatchObject({ code: "SERVICE_HOLIDAY_NOT_FOUND" });
      const removedLog = await sql`select resource_id from app.activity_logs where action = 'SERVICE_HOLIDAY_REMOVED' and request_id = ${removeRequest}`;
      expect(removedLog).toEqual([{ resource_id: upcoming }]);
    } finally {
      await sql`delete from app.service_holidays where holiday_date in (${monday}::date, ${upcoming}::date)`;
    }
  });

  it("pelapor dapat berkomentar pada laporannya sampai laporan berakhir (PRD FR-016)", async () => {
    const technicianMaster = (await sql<Array<{ id: string }>>`select id from app.technicians where user_id = ${actors.technician.id}`)[0];
    const ticket = await actorTransaction(actors.reporter, (tx) => createTicket(tx, actors.reporter, {
      room_id: tultRoomId, facility_id: null, title: "Proyektor kelas berkedip",
      description: "Proyektor di depan kelas berkedip setiap beberapa menit.", urgent_flag: false, attachment_ids: [],
    }, crypto.randomUUID()));
    const triaged = await actorTransaction(actors.coordinator, (tx) => triageTicket(tx, actors.coordinator, ticket.id, {
      action: "TRIAGE", category_id: electricalCategoryId, priority: "MEDIUM", expected_version: ticket.version,
    }, crypto.randomUUID()));
    const assigned = await actorTransaction(actors.coordinator, (tx) => assignTicket(tx, actors.coordinator, ticket.id, {
      handler_type: "INTERNAL", internal_technician_id: technicianMaster.id, expected_version: triaged.version,
    }, crypto.randomUUID()));
    const started = await actorTransaction(actors.technician, (tx) => transitionTicket(tx, actors.technician, ticket.id, {
      action: "START", expected_version: assigned.version,
    }, crypto.randomUUID()));

    // While the work runs, the reporter can still add details and the technician hears about them.
    const comment = await actorTransaction(actors.reporter, (tx) => addComment(tx, actors.reporter, ticket.id, {
      body: "Kedipnya makin sering setelah pukul sepuluh.", visibility: "PUBLIC",
    }, crypto.randomUUID()));
    expect(comment.visibility).toBe("PUBLIC");
    const notice = await sql`select id from app.notifications where recipient_id = ${actors.technician.id} and event_key = ${`TICKET:COMMENT:${comment.id}`}`;
    expect(notice).toHaveLength(1);
    await expect(actorTransaction(actors.reporter, (tx) => addComment(tx, actors.reporter, ticket.id, {
      body: "Catatan untuk tim saja.", visibility: "INTERNAL",
    }, crypto.randomUUID()))).rejects.toMatchObject({ code: "FORBIDDEN_VISIBILITY" });

    // Once the report ends, a comment is refused with that reason instead of "not found".
    await actorTransaction(actors.coordinator, (tx) => transitionTicket(tx, actors.coordinator, ticket.id, {
      action: "CANCEL", reason: "Proyektor diganti unit baru oleh bagian aset", expected_version: started.version,
    }, crypto.randomUUID()));
    await expect(actorTransaction(actors.reporter, (tx) => addComment(tx, actors.reporter, ticket.id, {
      body: "Terima kasih.", visibility: "PUBLIC",
    }, crypto.randomUUID()))).rejects.toMatchObject({ code: "TERMINAL_TICKET" });
  });

  it("tindakan pelapor dari halaman lama ditolak dengan alasan, bukan 'tidak ditemukan'", async () => {
    const ticket = await actorTransaction(actors.reporter, (tx) => createTicket(tx, actors.reporter, {
      room_id: tultRoomId, facility_id: null, title: "Kursi kelas patah",
      description: "Satu kursi di barisan depan patah kakinya.", urgent_flag: false, attachment_ids: [],
    }, crypto.randomUUID()));
    const asked = await actorTransaction(actors.coordinator, (tx) => triageTicket(tx, actors.coordinator, ticket.id, {
      action: "REQUEST_INFORMATION", question: "Kursi di meja nomor berapa?", expected_version: ticket.version,
    }, crypto.randomUUID()));
    await actorTransaction(actors.coordinator, (tx) => transitionTicket(tx, actors.coordinator, ticket.id, {
      action: "CANCEL", reason: "Laporan ganda dengan tiket lain", expected_version: asked.version,
    }, crypto.randomUUID()));

    // The reporter answers from a page opened before the cancellation.
    await expect(actorTransaction(actors.reporter, (tx) => supplyInformation(tx, actors.reporter, ticket.id, {
      body: "Meja nomor tiga.", expected_version: asked.version, attachment_ids: [],
    }, crypto.randomUUID()))).rejects.toMatchObject({ code: "INVALID_TICKET_STATE" });
  });

  it("Koordinator menandai laporan duplikat tanpa membuka laporan utama kepada pelapornya (PRD FR-022)", async () => {
    const email = `svc-reporter3.${crypto.randomUUID().slice(0, 8)}@example.test`;
    const { data, error } = await supabase.auth.admin.createUser({ email, password: `Local-${crypto.randomUUID().slice(0, 8)}-aA1!`, email_confirm: true });
    if (error || !data.user) throw error ?? new Error("Auth fixture failed");
    authUsers.push(data.user);
    await sql`
      insert into app.users (id, role_id, display_name, email, is_active, must_change_password)
      select ${data.user.id}, id, 'reporter3', ${email}, true, false from app.roles where code = 'REPORTER'
    `;
    const reporter3: Actor = { id: data.user.id, displayName: "reporter3", email, role: "REPORTER", mustChangePassword: false };
    const report = (actor: Actor, title: string) => actorTransaction(actor, (tx) => createTicket(tx, actor, {
      room_id: tultRoomId, facility_id: null, title, description: "Uraian laporan untuk uji penandaan duplikat.",
      urgent_flag: false, attachment_ids: [],
    }, crypto.randomUUID()));
    const mark = (ticketId: string, version: number, target: { duplicate_of_ticket_id?: string; duplicate_of_ticket_number?: string }) =>
      actorTransaction(actors.coordinator, (tx) => markDuplicate(tx, actors.coordinator, ticketId, {
        ...target, reason: "Masalah dan lokasinya sama", expected_version: version,
      }, crypto.randomUUID()));

    const main = await report(actors.reporter, "Pintu kelas macet");
    const mainTriaged = await actorTransaction(actors.coordinator, (tx) => triageTicket(tx, actors.coordinator, main.id, {
      action: "TRIAGE", category_id: electricalCategoryId, priority: "LOW", expected_version: main.version,
    }, crypto.randomUUID()));
    const source = await report(reporter3, "Pintu ruang kelas sulit dibuka");

    // References that would break the record are refused with a reason.
    await expect(mark(source.id, source.version, { duplicate_of_ticket_id: source.id })).rejects.toMatchObject({ code: "INVALID_DUPLICATE_TARGET" });
    await expect(mark(source.id, source.version, { duplicate_of_ticket_number: "SIPEKA-1999-000001" })).rejects.toMatchObject({ code: "INVALID_DUPLICATE_TARGET" });

    const candidates = await actorTransaction(actors.coordinator, (tx) => duplicateCandidates(tx, source.id));
    expect(candidates.map((item) => item.id)).toContain(main.id);
    const marked = await mark(source.id, source.version, { duplicate_of_ticket_number: main.ticket_number.toLowerCase() });
    expect(marked).toMatchObject({ status: "REJECTED", duplicate_of_ticket_id: main.id, duplicate_of_ticket_number: main.ticket_number });
    expect(await actorTransaction(actors.coordinator, (tx) => duplicateCount(tx, main.id))).toBe(1);
    const notice = await sql`select id from app.notifications where recipient_id = ${reporter3.id} and event_key = ${`TICKET:DUPLICATE:${source.id}`}`;
    expect(notice).toHaveLength(1);

    // The source reporter keeps their report and sees only a safe summary of the main one (BR-024).
    const own = await actorTransaction(reporter3, (tx) => ticketDetail(tx, source.id));
    expect(own.ticket).toMatchObject({ status: "REJECTED", duplicate_of_ticket_id: main.id });
    const summary = await actorTransaction(reporter3, (tx) => duplicateTarget(tx, source.id));
    expect(summary).toEqual({
      id: main.id, ticket_number: main.ticket_number, title: "Pintu kelas macet", status: mainTriaged.status,
      is_mine: false, is_following: false, can_follow: true,
    });
    await expect(actorTransaction(reporter3, (tx) => ticketDetail(tx, main.id))).rejects.toMatchObject({ code: "TICKET_NOT_FOUND" });
    expect(await actorTransaction(actors.reporter, (tx) => duplicateTarget(tx, source.id))).toBeNull();
    await actorTransaction(reporter3, (tx) => followTicket(tx, reporter3, main.id, crypto.randomUUID()));
    expect(await actorTransaction(reporter3, (tx) => duplicateTarget(tx, source.id))).toMatchObject({ is_following: true, can_follow: true });

    // A duplicate cannot become a main report, and the database refuses the same mistakes directly.
    const second = await report(reporter3, "Pintu kelas masih macet");
    await expect(mark(second.id, second.version, { duplicate_of_ticket_id: source.id })).rejects.toMatchObject({ code: "INVALID_DUPLICATE_TARGET" });
    for (const target of [source.id, second.id]) {
      await expect(actorTransaction(actors.coordinator, (tx) => tx`
        update app.tickets
        set status = 'REJECTED', duplicate_of_ticket_id = ${target}, terminal_reason = 'Langsung',
          terminated_at = clock_timestamp(), version = version + 1
        where id = ${second.id}
      `)).rejects.toMatchObject({ code: "23514" });
    }
  });

  it("pelapor menilai laporan yang ditutup sekali saja dan dapat membuat laporan lanjutan", async () => {
    const technicianMaster = (await sql<Array<{ id: string }>>`select id from app.technicians where user_id = ${actors.technician.id}`)[0];
    const ticket = await actorTransaction(actors.reporter, (tx) => createTicket(tx, actors.reporter, {
      room_id: tultRoomId, facility_id: null, title: "Stopkontak kelas tidak berfungsi",
      description: "Stopkontak di dekat meja dosen tidak mengalirkan listrik.", urgent_flag: false, attachment_ids: [],
    }, crypto.randomUUID()));
    expect(ticket.ticket_number).toMatch(/^SIPEKA-[0-9]{4}-[0-9]{6}$/);
    const triaged = await actorTransaction(actors.coordinator, (tx) => triageTicket(tx, actors.coordinator, ticket.id, {
      action: "TRIAGE", category_id: electricalCategoryId, priority: "HIGH", expected_version: ticket.version,
    }, crypto.randomUUID()));
    const assigned = await actorTransaction(actors.coordinator, (tx) => assignTicket(tx, actors.coordinator, ticket.id, {
      handler_type: "INTERNAL", internal_technician_id: technicianMaster.id, expected_version: triaged.version,
    }, crypto.randomUUID()));
    const started = await actorTransaction(actors.technician, (tx) => transitionTicket(tx, actors.technician, ticket.id, {
      action: "START", expected_version: assigned.version,
    }, crypto.randomUUID()));
    const resolution = await actorTransaction(actors.technician, (tx) => submitResolution(tx, actors.technician, ticket.id, {
      action_summary: "Kabel stopkontak disambung ulang", test_result: "Arus listrik normal",
      no_photo_reason: "Pengujian integrasi", occurred_at: new Date().toISOString(), attachment_ids: [], expected_version: started.version,
    }, crypto.randomUUID()));
    await actorTransaction(actors.coordinator, (tx) => verifyResolution(tx, actors.coordinator, resolution.id, {
      decision: "ACCEPTED", notes: "Stopkontak sudah diuji.", verified_at: new Date().toISOString(), expected_version: resolution.version,
    }, crypto.randomUUID()));

    const feedback = await actorTransaction(actors.reporter, (tx) => submitTicketFeedback(tx, actors.reporter, ticket.id, {
      rating: 2, comment: "Perbaikan lama sekali.",
    }, crypto.randomUUID()));
    expect(feedback).toMatchObject({ rating: 2, comment: "Perbaikan lama sekali." });
    await expect(actorTransaction(actors.reporter, (tx) => submitTicketFeedback(tx, actors.reporter, ticket.id, {
      rating: 5, comment: null,
    }, crypto.randomUUID()))).rejects.toMatchObject({ code: "FEEDBACK_EXISTS" });

    // A low rating reaches coordinators; technicians cannot read ratings at all.
    const alerts = await sql`
      select id from app.notifications where recipient_id = ${actors.coordinator.id} and event_key = ${`TICKET:FEEDBACK_LOW:${ticket.id}`}
    `;
    expect(alerts).toHaveLength(1);
    const technicianView = await actorTransaction(actors.technician, (tx) => tx`select rating from app.ticket_feedback where ticket_id = ${ticket.id}`);
    expect(technicianView).toHaveLength(0);
    const analytics = await actorTransaction(actors.coordinator, (tx) => ticketAnalytics(tx, 7));
    expect(analytics.satisfaction.total).toBeGreaterThan(0);
    expect(analytics.onTimeRate).not.toBeNull();

    const followUp = await actorTransaction(actors.reporter, (tx) => createTicket(tx, actors.reporter, {
      room_id: tultRoomId, facility_id: null, title: "Lanjutan: Stopkontak kelas tidak berfungsi",
      description: "Stopkontak kembali mati setelah diperbaiki.", urgent_flag: false, related_ticket_id: ticket.id, attachment_ids: [],
    }, crypto.randomUUID()));
    const [link] = await sql<Array<{ related_ticket_id: string }>>`select related_ticket_id from app.tickets where id = ${followUp.id}`;
    expect(link.related_ticket_id).toBe(ticket.id);
    await expect(actorTransaction(actors.reporter, (tx) => createTicket(tx, actors.reporter, {
      room_id: tultRoomId, facility_id: null, title: "Rujukan yang tidak dikenal",
      description: "Mencoba merujuk laporan yang tidak terlihat.", urgent_flag: false, related_ticket_id: crypto.randomUUID(), attachment_ids: [],
    }, crypto.randomUUID()))).rejects.toMatchObject({ code: "INVALID_RELATED_TICKET" });
  });

  it("pelapor lain mengikuti laporan aktif di ruangan, menerima kabarnya, tetapi hanya melihat progres", async () => {
    const email = `svc-reporter2.${crypto.randomUUID().slice(0, 8)}@example.test`;
    const { data, error } = await supabase.auth.admin.createUser({ email, password: `Local-${crypto.randomUUID().slice(0, 8)}-aA1!`, email_confirm: true });
    if (error || !data.user) throw error ?? new Error("Auth fixture failed");
    authUsers.push(data.user);
    await sql`
      insert into app.users (id, role_id, display_name, email, is_active, must_change_password)
      select ${data.user.id}, id, 'reporter2', ${email}, true, false from app.roles where code = 'REPORTER'
    `;
    const reporter2: Actor = { id: data.user.id, displayName: "reporter2", email, role: "REPORTER", mustChangePassword: false };

    const ticket = await actorTransaction(actors.reporter, (tx) => createTicket(tx, actors.reporter, {
      room_id: tultRoomId, facility_id: null, title: "AC ruang kelas tidak dingin",
      description: "AC hanya mengeluarkan angin tanpa rasa dingin sejak pagi.", urgent_flag: false, attachment_ids: [],
    }, crypto.randomUUID()));

    const open = await actorTransaction(reporter2, (tx) => roomOpenTickets(tx, tultRoomId));
    const listed = open.find((item) => item.id === ticket.id);
    expect(listed).toMatchObject({ is_mine: false, is_following: false, affected: 1 });
    expect(Object.keys(listed!).sort()).toEqual(["affected", "id", "is_following", "is_mine", "status", "submitted_at", "ticket_number", "title"]);

    await actorTransaction(reporter2, (tx) => followTicket(tx, reporter2, ticket.id, crypto.randomUUID()));
    await expect(actorTransaction(actors.reporter, (tx) => followTicket(tx, actors.reporter, ticket.id, crypto.randomUUID())))
      .rejects.toMatchObject({ code: "FOLLOW_UNAVAILABLE" });

    // Following grants progress, never the report itself.
    const hidden = await actorTransaction(reporter2, (tx) => tx`select id from app.tickets where id = ${ticket.id}`);
    expect(hidden).toHaveLength(0);
    const summary = await actorTransaction(reporter2, (tx) => followedTicketSummary(tx, ticket.id));
    expect(summary).toMatchObject({ ticket_number: ticket.ticket_number, status: "SUBMITTED", affected: 2 });
    expect(summary).not.toHaveProperty("description");

    await actorTransaction(actors.coordinator, (tx) => triageTicket(tx, actors.coordinator, ticket.id, {
      action: "TRIAGE", category_id: electricalCategoryId, priority: "MEDIUM", expected_version: ticket.version,
    }, crypto.randomUUID()));
    const followerNotices = await sql`select id from app.notifications where recipient_id = ${reporter2.id} and ticket_id = ${ticket.id}`;
    expect(followerNotices.length).toBeGreaterThan(0);

    const coordinatorList = await actorTransaction(actors.coordinator, (tx) => listTickets(tx, "FACILITY",
      parseTicketFilters({ q: ticket.ticket_number }), { page: 1, page_size: 10, offset: 0 }));
    expect(coordinatorList.items[0].follower_count).toBe(1);

    await actorTransaction(reporter2, (tx) => unfollowTicket(tx, reporter2, ticket.id));
    expect(await actorTransaction(reporter2, (tx) => followedTicketSummary(tx, ticket.id))).toBeNull();
  });

  it("riwayat ruangan menandai kategori yang berulang dan muncul di dashboard Koordinator", async () => {
    const runId = crypto.randomUUID().slice(0, 8).toUpperCase();
    const [room] = await sql<Array<{ id: string }>>`
      insert into app.rooms (building_id, code, name)
      values (${tultBuildingId}, ${`TULT-HIST-${runId}`}, ${`Ruang riwayat ${runId}`})
      returning id
    `;
    for (const daysAgo of [2, 20, 40]) {
      await sql`
        insert into app.tickets (reporter_id, room_id, category_id, title, description, priority, status, location_snapshot, submitted_at)
        values (${actors.reporter.id}, ${room.id}, ${electricalCategoryId}, 'Lampu ruang padam lagi',
          'Lampu utama ruang padam kembali.', 'MEDIUM', 'TRIAGED', ${sql.json({ room: { name: "Riwayat" } })},
          clock_timestamp() - ${daysAgo} * interval '1 day')
      `;
    }
    const history = await actorTransaction(actors.coordinator, (tx) => roomHistory(tx, room.id));
    expect(history.stats).toMatchObject({ received: 3, open: 3, closed: 0 });
    expect(history.recurring).toEqual([expect.objectContaining({ total: 3 })]);
    const dashboard = await actorTransaction(actors.coordinator, (tx) => recurringProblems(tx, 50));
    expect(dashboard.some((item) => item.room_id === room.id && item.total === 3)).toBe(true);
    const tickets = await actorTransaction(actors.coordinator, (tx) => listTickets(tx, "ALL", parseTicketFilters({ room: room.id }), { page: 1, page_size: 25, offset: 0 }));
    expect(tickets.total).toBe(3);
  });

  it("salinan email hanya untuk penerima yang ikut serta, lalu dikirim, dicoba ulang, ditolak, atau dilewati", async () => {
    const settings = {
      state: "READY",
      from: "SIPEKA Uji <no-reply@example.test>",
      transport: { host: "127.0.0.1", port: 2525, secure: false, requireTLS: false },
    } as const;
    const origin = "https://sipeka.example.test";
    const run = crypto.randomUUID().slice(0, 8);
    const notificationIds: string[] = [];
    const notify = async (recipientId: string, title: string, createdAt?: Date) => {
      const rows = await sql<Array<{ id: string }>>`
        insert into app.notifications (recipient_id, type, resource_type, resource_id, event_key, title, body, action_url, created_at)
        values (${recipientId}, 'LOAN_UPDATE', 'LOAN', ${crypto.randomUUID()}, ${`EMAIL-TEST:${run}:${title}`}, ${`${title} ${run}`},
          'Isi pribadi yang tidak boleh ikut ke email.', '/app/loans', ${createdAt ?? new Date()})
        returning id
      `;
      notificationIds.push(rows[0].id);
      return rows[0].id;
    };
    const delivery = async (notificationId: string) => (await sql<Array<{
      status: string; attempts: number; available_at: Date; sent_at: Date | null; last_error: string | null;
    }>>`
      select status, attempts, available_at, sent_at, last_error from app.email_deliveries where notification_id = ${notificationId}
    `)[0];
    const sent: OutgoingEmail[] = [];
    const send: SendEmail = async (message) => {
      if (message.subject.includes("sementara")) throw Object.assign(new Error("451 Coba lagi nanti"), { code: "EMESSAGE", responseCode: 451, permanent: false });
      if (message.subject.includes("ditolak")) throw Object.assign(new Error("550 Kotak surat tidak ada"), { code: "EENVELOPE", responseCode: 550, permanent: true });
      sent.push(message);
    };

    try {
      // Off until the reporter opts in; the choice is audited once, as consent.
      const consentRequest = crypto.randomUUID();
      await expect(actorTransaction(actors.reporter, (tx) => setEmailPreference(tx, actors.reporter, true, consentRequest)))
        .resolves.toEqual({ enabled: true, email: actors.reporter.email });
      const repeatRequest = crypto.randomUUID();
      await actorTransaction(actors.reporter, (tx) => setEmailPreference(tx, actors.reporter, true, repeatRequest));
      const consent = await sql`select action, resource_id, request_id from app.activity_logs where request_id in ${sql([consentRequest, repeatRequest])}`;
      expect(consent).toEqual([{ action: "EMAIL_NOTIFICATIONS_ENABLED", resource_id: actors.reporter.id, request_id: consentRequest }]);

      // Nobody reads or changes another person's choice.
      const seenByCoordinator = await actorTransaction(actors.coordinator, (tx) => tx`select user_id from app.notification_preferences`);
      expect(seenByCoordinator).toEqual([]);
      const changedByCoordinator = await actorTransaction(actors.coordinator, (tx) => tx`
        update app.notification_preferences set email_enabled = false where user_id = ${actors.reporter.id} returning user_id
      `);
      expect(changedByCoordinator).toHaveLength(0);
      await expect(actorTransaction(actors.coordinator, (tx) => tx`
        insert into app.notification_preferences (user_id, email_enabled) values (${actors.technician.id}, true)
      `)).rejects.toThrow(/row-level security/);

      // Only the opted-in recipient gets a queued copy.
      const delivered = await notify(actors.reporter.id, "Uji email terkirim");
      const transient = await notify(actors.reporter.id, "Uji email sementara");
      const rejected = await notify(actors.reporter.id, "Uji email ditolak");
      const stale = await notify(actors.reporter.id, "Uji email kedaluwarsa", new Date(Date.now() - 3 * 86_400_000));
      const coordinatorOnly = await notify(actors.coordinator.id, "Uji email koordinator");
      expect(await delivery(coordinatorOnly)).toBeUndefined();

      const first = await dispatchPendingEmails({ sql, send, settings, origin, limit: 100 });
      expect(first).toEqual({ configured: true, processed: 4, sent: 1, failed: 1, skipped: 1, retry_scheduled: 1 });
      expect(await delivery(delivered)).toMatchObject({ status: "SENT", attempts: 1, last_error: null, sent_at: expect.any(Date) });
      const retry = await delivery(transient);
      expect(retry).toMatchObject({ status: "PENDING", attempts: 1, last_error: "451 Coba lagi nanti" });
      expect(retry.available_at.getTime()).toBeGreaterThan(Date.now() + 60_000);
      expect(await delivery(rejected)).toMatchObject({ status: "FAILED", attempts: 1, last_error: "550 Kotak surat tidak ada" });
      expect(await delivery(stale)).toMatchObject({ status: "SKIPPED", last_error: "Expired before it could be sent" });

      // The email names the title and links back; the notification body stays in the app.
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({
        to: actors.reporter.email,
        subject: `[SIPEKA] Uji email terkirim ${run}`,
        headers: { "List-Unsubscribe": `<${origin}/app/notifications>`, "Auto-Submitted": "auto-generated" },
      });
      expect(sent[0].text).toContain(`${origin}/app/loans`);
      expect(`${sent[0].text}${sent[0].html}`).not.toContain("Isi pribadi");

      // An unreachable server fails no message: the one tried is rescheduled, the rest wait untried.
      const paused = await notify(actors.reporter.id, "Uji email jeda");
      await sql`update app.email_deliveries set available_at = clock_timestamp() where notification_id = ${transient}`;
      const unreachable: SendEmail = async () => { throw Object.assign(new Error("Connection refused"), { code: "ESOCKET" }); };
      expect(await dispatchPendingEmails({ sql, send: unreachable, settings, origin })).toMatchObject({ processed: 2, sent: 0, failed: 0, retry_scheduled: 2 });
      const triedAgain = await delivery(transient);
      const waiting = await delivery(paused);
      expect(triedAgain).toMatchObject({ status: "PENDING", attempts: 2, last_error: "Connection refused" });
      expect(waiting).toMatchObject({ status: "PENDING", attempts: 0, last_error: "Connection refused" });
      expect(waiting.available_at.getTime()).toBe(triedAgain.available_at.getTime());

      // After opting out nothing more is sent, even what was already queued.
      await actorTransaction(actors.reporter, (tx) => setEmailPreference(tx, actors.reporter, false, crypto.randomUUID()));
      await sql`update app.email_deliveries set available_at = clock_timestamp() where notification_id in ${sql([transient, paused])}`;
      expect(await dispatchPendingEmails({ sql, send, settings, origin })).toMatchObject({ processed: 2, sent: 0, skipped: 2 });
      expect(sent).toHaveLength(1);
      expect(await notify(actors.reporter.id, "Uji email setelah berhenti").then(delivery)).toBeUndefined();
      expect(await dispatchPendingEmails({ sql, send, settings: { state: "OFF" }, origin })).toEqual({
        configured: false, processed: 0, sent: 0, failed: 0, skipped: 0, retry_scheduled: 0,
      });

      // Only an Admin sees the outbox counts.
      const adminView = await actorTransaction(actors.admin, (tx) => loanReminderMonitoring(tx));
      expect(adminView.email.failed).toBeGreaterThanOrEqual(1);
      expect(adminView.email.sentLast24Hours).toBeGreaterThanOrEqual(1);
      const reporterView = await actorTransaction(actors.reporter, (tx) => loanReminderMonitoring(tx));
      expect(reporterView.email).toMatchObject({ pending: 0, processing: 0, failed: 0, sentLast24Hours: 0 });

      // Housekeeping drops copies that never went out in time and prunes finished ones after 30 days.
      await sql`
        insert into app.email_deliveries (notification_id, created_at) values (${coordinatorOnly}, clock_timestamp() - interval '3 days')
      `;
      await sql`
        update app.email_deliveries set created_at = clock_timestamp() - interval '31 days'
        where notification_id in ${sql([delivered, rejected, stale])}
      `;
      const retention = await sql.begin((tx) => pruneExpiredRecords(tx, new Date())) as Awaited<ReturnType<typeof pruneExpiredRecords>>;
      expect(retention.email_deliveries_expired).toBeGreaterThanOrEqual(1);
      expect(retention.email_deliveries).toBeGreaterThanOrEqual(3);
      expect(await delivery(coordinatorOnly)).toMatchObject({ status: "SKIPPED", last_error: "Expired before it could be sent" });
      expect(await delivery(delivered)).toBeUndefined();
    } finally {
      if (notificationIds.length) await sql`delete from app.notifications where id in ${sql(notificationIds)}`;
      await sql`delete from app.notification_preferences where user_id in ${sql([actors.reporter.id, actors.coordinator.id, actors.technician.id])}`;
    }
  });

  it("pengumuman gangguan diterbitkan staf, dibaca semua akun, diubah dengan versi, lalu diakhiri sebagai riwayat", async () => {
    const gkuBuildingId = "10000000-0000-4000-8000-000000000004";
    const itDomainId = "d0000000-0000-4000-8000-000000000002";
    const hour = 3_600_000;
    const run = crypto.randomUUID().slice(0, 8);
    const ids: string[] = [];
    const window = (fromHours: number, toHours: number) => ({
      starts_at: new Date(Date.now() + fromHours * hour).toISOString(),
      ends_at: new Date(Date.now() + toHours * hour).toISOString(),
    });
    const disruption = {
      kind: "DISRUPTION" as const,
      title: `Wi-Fi GKU sedang gangguan ${run}`,
      body: "Akses internet di lantai 2 dan 3 terputus.",
      building_id: gkuBuildingId,
      service_domain_id: itDomainId,
      ticket_number: null as string | null,
      ...window(-1, 3),
    };

    try {
      // Only coordinators and Admins publish.
      await expect(actorTransaction(actors.reporter, (tx) => publishAnnouncement(tx, actors.reporter, disruption, crypto.randomUUID())))
        .rejects.toThrow(/row-level security/);
      const publishRequest = crypto.randomUUID();
      const published = await actorTransaction(actors.coordinator, (tx) => publishAnnouncement(tx, actors.coordinator, disruption, publishRequest));
      ids.push(published.id);
      expect(published).toMatchObject({ title: disruption.title, building_name: "GKU", service_domain_name: "Teknologi Informasi", version: 1, ended_at: null });
      const publishedLog = await sql`select action, resource_type, safe_changes from app.activity_logs where request_id = ${publishRequest}`;
      expect(publishedLog).toEqual([{ action: "ANNOUNCEMENT_PUBLISHED", resource_type: "announcement", safe_changes: expect.objectContaining({ title: disruption.title, building_id: gkuBuildingId }) }]);

      // Windows and scope are checked.
      const refused = (input: typeof disruption) => actorTransaction(actors.coordinator, (tx) => publishAnnouncement(tx, actors.coordinator, input, crypto.randomUUID()));
      await expect(refused({ ...disruption, ...window(2, 1) })).rejects.toMatchObject({ code: "INVALID_ANNOUNCEMENT_WINDOW" });
      await expect(refused({ ...disruption, ...window(-3, -1) })).rejects.toMatchObject({ code: "INVALID_ANNOUNCEMENT_WINDOW" });
      await expect(refused({ ...disruption, ...window(-8 * 24, 2) })).rejects.toMatchObject({ code: "INVALID_ANNOUNCEMENT_WINDOW" });
      await expect(refused({ ...disruption, ...window(0, 32 * 24) })).rejects.toMatchObject({ code: "INVALID_ANNOUNCEMENT_WINDOW" });
      await expect(refused({ ...disruption, building_id: crypto.randomUUID() })).rejects.toMatchObject({ code: "INVALID_ANNOUNCEMENT_SCOPE" });

      // Everyone signed in reads what is in force; planned work shows ahead only within the horizon.
      const maintenance = await actorTransaction(actors.admin, (tx) => publishAnnouncement(tx, actors.admin, {
        kind: "MAINTENANCE", title: `Pemeliharaan listrik kampus ${run}`, body: "", building_id: null, service_domain_id: null, ticket_number: null, ...window(2, 4),
      }, crypto.randomUUID()));
      ids.push(maintenance.id);
      const seenByReporter = await actorTransaction(actors.reporter, (tx) => currentAnnouncements(tx));
      expect(seenByReporter.map((item) => item.id)).toEqual(expect.arrayContaining([published.id, maintenance.id]));
      expect(seenByReporter.findIndex((item) => item.id === published.id)).toBeLessThan(seenByReporter.findIndex((item) => item.id === maintenance.id));
      const soon = await actorTransaction(actors.reporter, (tx) => currentAnnouncements(tx, { upcomingWithinHours: 1 }));
      expect(soon.map((item) => item.id)).toContain(published.id);
      expect(soon.map((item) => item.id)).not.toContain(maintenance.id);

      // Edits need the version read; each change is audited from and to.
      const updateRequest = crypto.randomUUID();
      const extended = await actorTransaction(actors.admin, (tx) => updateAnnouncement(tx, actors.admin, published.id, {
        ...disruption, title: `Wi-Fi GKU masih gangguan ${run}`, ...window(-1, 6), starts_at: published.starts_at, expected_version: 1,
      }, updateRequest));
      expect(extended).toMatchObject({ version: 2, title: `Wi-Fi GKU masih gangguan ${run}` });
      const updateLog = await sql<Array<{ safe_changes: { from: Record<string, unknown>; to: Record<string, unknown> } }>>`
        select safe_changes from app.activity_logs where request_id = ${updateRequest} and action = 'ANNOUNCEMENT_UPDATED'
      `;
      expect(Object.keys(updateLog[0].safe_changes.to).sort()).toEqual(["ends_at", "title"]);
      await expect(actorTransaction(actors.coordinator, (tx) => updateAnnouncement(tx, actors.coordinator, published.id, {
        ...disruption, expected_version: 1,
      }, crypto.randomUUID()))).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
      const reporterUpdate = await actorTransaction(actors.reporter, (tx) => tx`
        update app.service_announcements set title = 'Diubah pelapor' where id = ${published.id} returning id
      `);
      expect(reporterUpdate).toHaveLength(0);

      // Ending moves it to history, with the note; after that it cannot change, even by the owner role.
      const endRequest = crypto.randomUUID();
      const ended = await actorTransaction(actors.coordinator, (tx) => endAnnouncement(tx, actors.coordinator, published.id, {
        expected_version: 2, note: "Sudah pulih pukul 14.30",
      }, endRequest));
      expect(ended).toMatchObject({ version: 3, end_note: "Sudah pulih pukul 14.30", ended_at: expect.any(String) });
      const endLog = await sql`select safe_changes from app.activity_logs where request_id = ${endRequest} and action = 'ANNOUNCEMENT_ENDED'`;
      expect(endLog[0].safe_changes).toMatchObject({ note: "Sudah pulih pukul 14.30" });
      const afterEnd = await actorTransaction(actors.reporter, async (tx) => ({
        current: await currentAnnouncements(tx),
        recent: await recentAnnouncements(tx),
      }));
      expect(afterEnd.current.map((item) => item.id)).not.toContain(published.id);
      expect(afterEnd.recent.map((item) => item.id)).toContain(published.id);
      await expect(actorTransaction(actors.coordinator, (tx) => endAnnouncement(tx, actors.coordinator, published.id, {
        expected_version: 3, note: null,
      }, crypto.randomUUID()))).rejects.toMatchObject({ code: "ANNOUNCEMENT_OVER" });
      await expect(sql`update app.service_announcements set title = 'Diubah setelah berakhir' where id = ${published.id}`)
        .rejects.toThrow(/ended announcement cannot change/);

      // Planned work can be called off before it starts.
      const cancelled = await actorTransaction(actors.admin, (tx) => endAnnouncement(tx, actors.admin, maintenance.id, {
        expected_version: 1, note: null,
      }, crypto.randomUUID()));
      expect(cancelled.ended_at).not.toBeNull();
    } finally {
      if (ids.length) await sql`delete from app.service_announcements where id in ${sql(ids)}`;
    }
  });

  it("pengumuman menautkan laporan yang dapat diikuti pelapor lain, tanpa membuka laporan itu sendiri", async () => {
    const run = crypto.randomUUID().slice(0, 8);
    const email = `svc-reporter3.${run}@example.test`;
    const { data, error } = await supabase.auth.admin.createUser({ email, password: `Local-${run}-aA1!`, email_confirm: true });
    if (error || !data.user) throw error ?? new Error("Auth fixture failed");
    authUsers.push(data.user);
    await sql`
      insert into app.users (id, role_id, display_name, email, is_active, must_change_password)
      select ${data.user.id}, id, 'reporter3', ${email}, true, false from app.roles where code = 'REPORTER'
    `;
    const neighbour: Actor = { id: data.user.id, displayName: "reporter3", email, role: "REPORTER", mustChangePassword: false };
    const ticket = await actorTransaction(actors.reporter, (tx) => createTicket(tx, actors.reporter, {
      room_id: tultRoomId, facility_id: null, title: `Wi-Fi TULT terputus ${run}`,
      description: "Jaringan nirkabel di lantai dua terputus sejak pagi.", urgent_flag: false, attachment_ids: [],
    }, crypto.randomUUID()));
    const hour = 3_600_000;
    const input = {
      kind: "DISRUPTION" as const, title: `Wi-Fi TULT sedang gangguan ${run}`, body: "", building_id: null, service_domain_id: null,
      starts_at: new Date(Date.now() - hour).toISOString(), ends_at: new Date(Date.now() + 3 * hour).toISOString(),
      ticket_number: ticket.ticket_number.toLowerCase() as string | null,
    };
    const ids: string[] = [];
    const parsed = announcementInputSchema.parse(input);

    try {
      // Only a coordinator links a report, and only an open one that exists.
      await expect(actorTransaction(actors.admin, (tx) => publishAnnouncement(tx, actors.admin, parsed, crypto.randomUUID())))
        .rejects.toMatchObject({ code: "ANNOUNCEMENT_TICKET_FORBIDDEN" });
      await expect(actorTransaction(actors.coordinator, (tx) => publishAnnouncement(tx, actors.coordinator, { ...parsed, ticket_number: "SIPEKA-1999-000001" }, crypto.randomUUID())))
        .rejects.toMatchObject({ code: "ANNOUNCEMENT_TICKET_NOT_FOUND" });
      const linked = await actorTransaction(actors.coordinator, (tx) => publishAnnouncement(tx, actors.coordinator, parsed, crypto.randomUUID()));
      ids.push(linked.id);
      expect(linked.ticket).toMatchObject({ id: ticket.id, ticket_number: ticket.ticket_number, status: "SUBMITTED", can_follow: false, is_mine: false });

      // Readers learn the number and status; the reporter who filed it sees it as theirs, another can follow it.
      const seenByOwner = (await actorTransaction(actors.reporter, (tx) => currentAnnouncements(tx))).find((item) => item.id === linked.id);
      expect(seenByOwner?.ticket).toMatchObject({ is_mine: true, can_follow: false, is_following: false });
      const seenByNeighbour = (await actorTransaction(neighbour, (tx) => currentAnnouncements(tx))).find((item) => item.id === linked.id);
      expect(seenByNeighbour?.ticket).toMatchObject({ is_mine: false, can_follow: true, is_following: false });
      expect(Object.keys(seenByNeighbour!.ticket!).sort()).toEqual(["can_follow", "id", "is_following", "is_mine", "status", "ticket_number"]);
      await actorTransaction(neighbour, (tx) => followTicket(tx, neighbour, ticket.id, crypto.randomUUID()));
      const followed = (await actorTransaction(neighbour, (tx) => currentAnnouncements(tx))).find((item) => item.id === linked.id);
      expect(followed?.ticket).toMatchObject({ is_following: true });
      expect(await actorTransaction(neighbour, (tx) => tx`select id from app.tickets where id = ${ticket.id}`)).toHaveLength(0);

      // The function answers only for linked reports.
      const other = await actorTransaction(actors.reporter, (tx) => createTicket(tx, actors.reporter, {
        room_id: tultRoomId, facility_id: null, title: `Stopkontak longgar ${run}`,
        description: "Stopkontak di dinding belakang longgar.", urgent_flag: false, attachment_ids: [],
      }, crypto.randomUUID()));
      expect(await actorTransaction(neighbour, (tx) => tx`select * from app.announcement_ticket(${other.id})`)).toHaveLength(0);

      // An Admin edit that keeps the number keeps the link; a closed report cannot be linked.
      const retitled = await actorTransaction(actors.admin, (tx) => updateAnnouncement(tx, actors.admin, linked.id, {
        ...parsed, title: `Wi-Fi TULT masih gangguan ${run}`, starts_at: linked.starts_at, ticket_number: ticket.ticket_number, expected_version: 1,
      }, crypto.randomUUID()));
      expect(retitled).toMatchObject({ version: 2, ticket: { id: ticket.id } });
      const cancelled = await actorTransaction(actors.reporter, (tx) => transitionTicket(tx, actors.reporter, other.id, {
        action: "CANCEL", reason: "Sudah diperbaiki sendiri", expected_version: other.version,
      }, crypto.randomUUID()));
      expect(cancelled.status).toBe("CANCELLED");
      await expect(actorTransaction(actors.coordinator, (tx) => updateAnnouncement(tx, actors.coordinator, linked.id, {
        ...parsed, starts_at: linked.starts_at, ticket_number: other.ticket_number, expected_version: 2,
      }, crypto.randomUUID()))).rejects.toMatchObject({ code: "ANNOUNCEMENT_TICKET_CLOSED" });
      const unlinked = await actorTransaction(actors.coordinator, (tx) => updateAnnouncement(tx, actors.coordinator, linked.id, {
        ...parsed, starts_at: linked.starts_at, ticket_number: null, expected_version: 2,
      }, crypto.randomUUID()));
      expect(unlinked.ticket).toBeNull();
    } finally {
      if (ids.length) await sql`delete from app.service_announcements where id in ${sql(ids)}`;
    }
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
