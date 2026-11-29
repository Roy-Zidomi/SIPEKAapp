import { describe, expect, it } from "vitest";

import { isCalendarDay } from "@/lib/format/datetime";
import {
  actionsInCategory, activityCategory, activityLabel, activityResourceHref, activityResourceLabel, isActivityCategory,
} from "@/modules/audit/catalog";
import { activityRange, parseActivityFilters } from "@/modules/audit/queries";
import { bookingDecisionSchema, bookingTransitionSchema } from "@/modules/bookings/schemas";
import { transitionSchema, triageSchema } from "@/modules/tickets/schemas";

describe("katalog log aktivitas", () => {
  it("memberi label dan kategori untuk aksi yang dikenal, dan teks terbaca untuk yang belum", () => {
    expect(activityLabel("RESOURCE_BLACKOUT_CREATED")).toBe("Ruang ditutup sementara");
    expect(activityCategory("RESOURCE_BLACKOUT_CREATED")).toBe("bookings");
    expect(activityLabel("SOMETHING_NEW_HAPPENED")).toBe("Something new happened");
    expect(activityCategory("SOMETHING_NEW_HAPPENED")).toBeUndefined();
    expect(activityResourceLabel("ticket-categories")).toBe("Kategori laporan");
    expect(activityResourceLabel("brand_new")).toBe("Brand new");
  });

  it("mengelompokkan aksi per kategori tanpa tumpang tindih", () => {
    expect(actionsInCategory("bookings")).toEqual(expect.arrayContaining(["BOOKING_APPROVE", "RESOURCE_BLACKOUT_DELETED"]));
    expect(actionsInCategory("admin")).toEqual(expect.arrayContaining(["SERVICE_HOLIDAY_ADDED", "SERVICE_HOLIDAY_REMOVED"]));
    expect(actionsInCategory("account")).toEqual(expect.arrayContaining(["EMAIL_NOTIFICATIONS_ENABLED", "EMAIL_NOTIFICATIONS_DISABLED"]));
    expect(actionsInCategory("announcements")).toEqual(["ANNOUNCEMENT_PUBLISHED", "ANNOUNCEMENT_UPDATED", "ANNOUNCEMENT_ENDED"]);
    expect(actionsInCategory("automation")).toEqual(["HOUSEKEEPING_JOB", "LOAN_REMINDER_JOB"]);
    expect(actionsInCategory("tickets")).not.toContain("BOOKING_APPROVE");
    expect(isActivityCategory("bookings")).toBe(true);
    expect(isActivityCategory("toString")).toBe(false);
  });

  it("mengenali setiap aksi yang disusun dari aksi permintaan tiket dan booking", () => {
    // Commands record `TICKET_${action}` and `BOOKING_${decision}`; read the codes from the schemas themselves.
    const codes = [
      ...triageSchema.options.map((option) => `TICKET_${option.shape.action.value}`),
      ...transitionSchema.options.map((option) => `TICKET_${option.shape.action.value}`),
      ...bookingDecisionSchema.options.map((option) => `BOOKING_${option.shape.decision.value}`),
      ...bookingTransitionSchema.shape.action.options.map((action) => `BOOKING_${action}`),
    ];
    expect(codes).toContain("TICKET_TRIAGE");
    // markDuplicate records its own code (PRD FR-022).
    for (const code of [...codes, "TICKET_DUPLICATE"]) expect(activityCategory(code), code).toBeDefined();
  });

  it("hanya menautkan objek yang dapat dibuka Admin", () => {
    const id = "84000000-0000-4000-8000-000000000001";
    expect(activityResourceHref("booking", id)).toBe(`/app/bookings/${id}`);
    expect(activityResourceHref("bookable_resource", id)).toBe(`/app/admin/services/resources/${id}`);
    expect(activityResourceHref("announcement", id)).toBe(`/app/announcements#pengumuman-${id}`);
    expect(activityResourceHref("ticket", id)).toBeUndefined();
    expect(activityResourceHref("booking", "housekeeping")).toBeUndefined();
  });
});

describe("filter log aktivitas", () => {
  it("menolak tanggal yang tidak ada dan membuang filter yang tidak valid", () => {
    expect(isCalendarDay("2026-02-28")).toBe(true);
    expect(isCalendarDay("2026-02-31")).toBe(false);
    expect(isCalendarDay("29-10-2026")).toBe(false);
    expect(parseActivityFilters({ category: "unknown", from: "2026-02-31", to: "2026-10-01", q: "   " }))
      .toEqual({ category: undefined, from: undefined, to: "2026-10-01", q: undefined });
  });

  it("mengabaikan tanggal akhir sebelum tanggal awal dan membatasi panjang pencarian", () => {
    const filters = parseActivityFilters({ category: "loans", from: "2026-10-10", to: "2026-10-01", q: ` ${"a".repeat(150)} ` });
    expect(filters).toEqual({ category: "loans", from: "2026-10-10", to: undefined, q: "a".repeat(100) });
    expect(parseActivityFilters({ category: ["admin", "loans"] }).category).toBe("admin");
  });

  it("menghitung batas hari dalam waktu kampus, termasuk seluruh tanggal akhir", () => {
    expect(activityRange({ from: "2026-10-01", to: "2026-10-31" })).toEqual({
      from: "2026-09-30T17:00:00.000Z",
      to: "2026-10-31T17:00:00.000Z",
    });
    expect(activityRange({})).toEqual({ from: null, to: null });
  });
});
