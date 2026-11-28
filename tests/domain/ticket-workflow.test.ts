import { describe, expect, it } from "vitest";

import {
  assertExpectedVersion,
  assertTransition,
  canPerform,
  canTransition,
  reporterCanCancel,
  ticketStatuses,
} from "@/modules/tickets/domain";
import { canRecordWork } from "@/modules/tickets/work-handler";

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

  it("hanya pelaksana aktif yang mencatat pekerjaan (PRD BR-011)", () => {
    const technician = { id: "teknisi-a", role: "TECHNICIAN" as const };
    const otherTechnician = { id: "teknisi-b", role: "TECHNICIAN" as const };
    const coordinator = { id: "koordinator", role: "COORDINATOR" as const };
    const reporter = { id: "pelapor", role: "REPORTER" as const };
    const internal = { handler_type: "INTERNAL" as const, technician_user_id: "teknisi-a" };
    const vendor = { handler_type: "EXTERNAL" as const, technician_user_id: null };

    expect(canRecordWork(technician, internal)).toBe(true);
    expect(canRecordWork(otherTechnician, internal)).toBe(false);
    expect(canRecordWork(coordinator, internal)).toBe(false);
    expect(canRecordWork(coordinator, vendor)).toBe(true);
    expect(canRecordWork(technician, vendor)).toBe(false);
    expect(canRecordWork(reporter, internal)).toBe(false);
    expect(canRecordWork(coordinator, null)).toBe(false);
  });

  it("menolak stale write menggunakan expected_version", () => {
    expect(() => assertExpectedVersion(4, 4)).not.toThrow();
    expect(() => assertExpectedVersion(5, 4)).toThrow(/sudah berubah/);
  });
});
