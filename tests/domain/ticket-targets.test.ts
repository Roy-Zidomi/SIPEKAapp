import { describe, expect, it } from "vitest";

import { describeTarget, targetDistance, targetState } from "@/modules/tickets/targets";

const submittedAt = "2026-10-09T01:00:00Z";
const targetAt = "2026-10-09T05:00:00Z"; // four hours later

describe("ticket targets", () => {
  it("menilai laporan terbuka terhadap target prioritasnya", () => {
    const at = (iso: string) => targetState({ status: "IN_PROGRESS", submittedAt, targetAt, now: new Date(iso) });
    expect(at("2026-10-09T02:00:00Z")).toBe("ON_TRACK");
    expect(at("2026-10-09T04:30:00Z")).toBe("DUE_SOON");
    expect(at("2026-10-09T05:00:01Z")).toBe("OVERDUE");
  });

  it("menilai laporan selesai dari waktu penutupan, bukan dari sekarang", () => {
    expect(targetState({ status: "CLOSED", submittedAt, targetAt, closedAt: "2026-10-09T04:59:00Z", now: new Date("2026-12-01T00:00:00Z") })).toBe("MET");
    expect(targetState({ status: "CLOSED", submittedAt, targetAt, closedAt: "2026-10-09T06:00:00Z" })).toBe("MISSED");
  });

  it("tidak memberi target pada laporan yang belum ditriage, ditolak, atau dibatalkan", () => {
    expect(targetState({ status: "SUBMITTED", submittedAt, targetAt: null })).toBe("UNSET");
    expect(targetState({ status: "REJECTED", submittedAt, targetAt })).toBe("NONE");
    expect(targetState({ status: "CANCELLED", submittedAt, targetAt })).toBe("NONE");
  });

  it("menjelaskan sisa waktu dan satuan target", () => {
    expect(targetDistance(targetAt, new Date("2026-10-09T02:00:00Z"))).toBe("tersisa 3 jam");
    expect(targetDistance(targetAt, new Date("2026-10-11T05:00:00Z"))).toBe("terlambat 2 hari");
    expect(describeTarget({ target_hours: 4, target_working_days: null })).toBe("4 jam");
    expect(describeTarget({ target_hours: null, target_working_days: 3 })).toBe("3 hari kerja");
  });
});
