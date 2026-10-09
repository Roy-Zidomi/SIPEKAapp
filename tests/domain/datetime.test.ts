import { describe, expect, it } from "vitest";

import { campusLocalToIso, formatDate, formatDateTime } from "@/lib/format/datetime";

describe("campus time", () => {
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
});
