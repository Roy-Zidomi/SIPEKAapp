import { describe, expect, it } from "vitest";

import {
  addCalendarDays, calendarWeekday, campusDayAndMinutes, campusLocalToIso, campusWeekStart, formatCalendarDay, formatDate, formatDateTime,
} from "@/lib/format/datetime";

describe("campus time", () => {
  it("menulis hari kalender lengkap dengan nama harinya tanpa bergeser zona waktu", () => {
    expect(formatCalendarDay("2026-12-25")).toBe("Jumat, 25 Desember 2026");
    expect(formatCalendarDay("2027-01-01")).toBe("Jumat, 1 Januari 2027");
    expect(formatCalendarDay("bukan-tanggal")).toBe("bukan-tanggal");
  });

  it("menafsirkan input datetime-local sebagai WIB, bukan zona perangkat", () => {
    expect(campusLocalToIso("2026-10-09T08:30")).toBe("2026-10-09T01:30:00.000Z");
    expect(campusLocalToIso("2026-10-09T00:15")).toBe("2026-10-08T17:15:00.000Z");
  });

  it("mendukung zona kampus lain dan zona dengan pergantian musim", () => {
    expect(campusLocalToIso("2026-10-09T08:30", "Asia/Makassar")).toBe("2026-10-09T00:30:00.000Z");
    expect(campusLocalToIso("2026-07-01T12:00", "Europe/Berlin")).toBe("2026-07-01T10:00:00.000Z");
    expect(campusLocalToIso("2026-01-15T12:00", "Europe/Berlin")).toBe("2026-01-15T11:00:00.000Z");
  });

  it("mengembalikan string kosong untuk input yang tidak lengkap", () => {
    expect(campusLocalToIso("")).toBe("");
    expect(campusLocalToIso(null)).toBe("");
    expect(campusLocalToIso("2026-10-09")).toBe("");
  });

  it("menampilkan tanggal WIB walau server berjalan dalam UTC", () => {
    // 23.30 UTC on 8 Oct is 06.30 WIB on 9 Oct.
    expect(formatDate("2026-10-08T23:30:00Z")).toMatch(/^9 /);
    expect(formatDateTime("2026-10-08T23:30:00Z")).toMatch(/06[.:]30/);
    expect(formatDateTime(null)).toBe("-");
    expect(formatDateTime("bukan tanggal", "Belum ada")).toBe("Belum ada");
  });

  it("menempatkan instan pada hari dan menit kalender WIB", () => {
    expect(campusDayAndMinutes("2026-10-08T23:30:00Z")).toEqual({ day: "2026-10-09", minutes: 6 * 60 + 30 });
    expect(campusDayAndMinutes(new Date("2026-10-09T16:59:00Z"))).toEqual({ day: "2026-10-09", minutes: 23 * 60 + 59 });
  });

  it("menghitung awal minggu Senin dalam WIB", () => {
    // Friday 9 Oct 2026 WIB; Sunday 11 Oct 20.00 UTC is already Monday 12 Oct in WIB.
    expect(campusWeekStart("2026-10-09T03:00:00Z")).toBe("2026-10-05");
    expect(campusWeekStart("2026-10-11T20:00:00Z")).toBe("2026-10-12");
    expect(addCalendarDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(calendarWeekday("2026-10-11")).toBe(0);
  });
});
