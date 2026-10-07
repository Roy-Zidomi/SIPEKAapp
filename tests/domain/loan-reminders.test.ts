import { describe, expect, it } from "vitest";

import {
  loanDeadlineState,
  loanDueSoonWindowHours,
  loanReminderEventKey,
  loanReminderStage,
  planLoanReminders,
} from "@/modules/loans/reminder-policy";

describe("loan deadline reminders", () => {
  const evaluatedAt = new Date("2026-10-07T00:00:00.000Z");

  it("mengelompokkan pinjaman dalam jendela 48 jam sebagai mendekati batas", () => {
    expect(loanDueSoonWindowHours).toBe(48);
    expect(loanReminderStage(new Date("2026-10-08T23:59:59.000Z"), evaluatedAt)).toBe("DUE_SOON");
    expect(loanReminderStage(new Date("2026-10-09T00:00:01.000Z"), evaluatedAt)).toBeNull();
  });

  it("menganggap waktu yang tepat pada batas dan setelahnya sebagai terlambat", () => {
    expect(loanReminderStage(new Date("2026-10-07T00:00:00.000Z"), evaluatedAt)).toBe("OVERDUE");
    expect(loanReminderStage(new Date("2026-10-06T23:59:59.000Z"), evaluatedAt)).toBe("OVERDUE");
  });

  it("menurunkan kondisi tenggat hanya untuk pinjaman yang sedang berjalan", () => {
    expect(loanDeadlineState("ON_LOAN", new Date("2026-10-10T00:00:00.000Z"), evaluatedAt)).toBe("NORMAL");
    expect(loanDeadlineState("ON_LOAN", new Date("2026-10-08T00:00:00.000Z"), evaluatedAt)).toBe("DUE_SOON");
    expect(loanDeadlineState("ON_LOAN", new Date("2026-10-06T00:00:00.000Z"), evaluatedAt)).toBe("OVERDUE");
    expect(loanDeadlineState("RETURNED", new Date("2026-10-06T00:00:00.000Z"), evaluatedAt)).toBeNull();
  });

  it("membuat event key stabil agar eksekusi ulang tidak menggandakan notifikasi", () => {
    const loanId = "00000000-0000-4000-8000-000000000001";
    expect(loanReminderEventKey(loanId, "DUE_SOON")).toBe(`LOAN:DEADLINE:DUE_SOON:${loanId}`);
    expect(loanReminderEventKey(loanId, "OVERDUE")).toBe(`LOAN:DEADLINE:OVERDUE:${loanId}`);
  });

  it("mengirim due-soon hanya ke peminjam dan overdue ke peminjam serta Admin", () => {
    const dueSoonId = "00000000-0000-4000-8000-000000000001";
    const overdueId = "00000000-0000-4000-8000-000000000002";
    const plan = planLoanReminders([
      { id: dueSoonId, requesterId: "reporter-a", dueAt: new Date("2026-10-08T00:00:00.000Z") },
      { id: overdueId, requesterId: "reporter-b", dueAt: new Date("2026-10-06T00:00:00.000Z") },
    ], ["admin-a", "admin-b"], evaluatedAt);

    expect(plan).toMatchObject({ dueSoonLoans: 1, overdueLoans: 1 });
    expect(plan.reminders.map((item) => [item.loanId, item.recipientId])).toEqual([
      [dueSoonId, "reporter-a"],
      [overdueId, "reporter-b"],
      [overdueId, "admin-a"],
      [overdueId, "admin-b"],
    ]);
    expect(new Set(plan.reminders.filter((item) => item.loanId === overdueId).map((item) => item.eventKey)).size).toBe(1);
  });
});
