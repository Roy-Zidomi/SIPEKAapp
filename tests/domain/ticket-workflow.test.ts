import { describe, expect, it } from "vitest";

import {
  assertExpectedVersion,
  assertTransition,
  canPerform,
  canTransition,
  reporterCanCancel,
  ticketStatuses,
} from "@/modules/tickets/domain";

describe("ticket workflow", () => {
  it("hanya mengizinkan transisi yang tercantum di kontrak MVP", () => {
    expect(canTransition("SUBMITTED", "TRIAGED")).toBe(true);
    expect(canTransition("WAITING", "RESOLVED")).toBe(false);
    expect(canTransition("RESOLVED", "CLOSED")).toBe(true);

    for (const terminal of ["CLOSED", "REJECTED", "CANCELLED"] as const) {
      for (const target of ticketStatuses) {
        expect(canTransition(terminal, target)).toBe(false);
      }
    }
  });

  it("memisahkan selesai pekerjaan dari penutupan terverifikasi", () => {
    expect(canTransition("IN_PROGRESS", "RESOLVED")).toBe(true);
    expect(canTransition("IN_PROGRESS", "CLOSED")).toBe(false);
    expect(() => assertTransition("IN_PROGRESS", "CLOSED")).toThrow(/tidak diizinkan/);
  });

  it("tidak memberi admin kewenangan operasional secara implisit", () => {
    expect(canPerform("ADMIN", "TRIAGE")).toBe(false);
    expect(canPerform("ADMIN", "VERIFY_RESOLUTION")).toBe(false);
    expect(canPerform("COORDINATOR", "VERIFY_RESOLUTION")).toBe(true);
  });

  it("pelapor dapat membatalkan sampai ada pelaksana (PRD FR-014)", () => {
    expect(ticketStatuses.filter(reporterCanCancel)).toEqual(["SUBMITTED", "NEED_INFORMATION", "TRIAGED"]);
  });

  it("menolak stale write menggunakan expected_version", () => {
    expect(() => assertExpectedVersion(4, 4)).not.toThrow();
    expect(() => assertExpectedVersion(5, 4)).toThrow(/sudah berubah/);
  });
});
