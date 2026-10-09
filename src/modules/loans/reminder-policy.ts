import { campusTimeZone } from "@/lib/format/datetime";

export const loanDueSoonWindowHours = 48;

export const loanDeadlineStates = ["NORMAL", "DUE_SOON", "OVERDUE"] as const;

export type LoanDeadlineState = (typeof loanDeadlineStates)[number];
export type LoanReminderStage = "DUE_SOON" | "OVERDUE";

type LoanReminderCandidate = {
  id: string;
  requesterId: string;
  dueAt: Date;
};

export type PlannedLoanReminder = {
  recipientId: string;
  loanId: string;
  stage: LoanReminderStage;
  eventKey: string;
  title: string;
  body: string;
  actionUrl: string;
};

export function loanReminderStage(
  dueAt: Date,
  evaluatedAt: Date,
  dueSoonWindowHours = loanDueSoonWindowHours,
): LoanReminderStage | null {
  const state = loanDeadlineState("ON_LOAN", dueAt, evaluatedAt, dueSoonWindowHours);
  return state === "NORMAL" ? null : state;
}

export function loanDeadlineState(
  status: string,
  dueAt: Date,
  evaluatedAt: Date,
  dueSoonWindowHours = loanDueSoonWindowHours,
): LoanDeadlineState | null {
  if (status !== "ON_LOAN") return null;

  const millisecondsUntilDue = dueAt.getTime() - evaluatedAt.getTime();
  if (millisecondsUntilDue <= 0) return "OVERDUE";
  if (millisecondsUntilDue <= dueSoonWindowHours * 60 * 60 * 1000) return "DUE_SOON";
  return "NORMAL";
}

export function loanReminderEventKey(loanId: string, stage: LoanReminderStage) {
  return `LOAN:DEADLINE:${stage}:${loanId}`;
}

export function formatLoanDeadline(value: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: campusTimeZone,
  }).format(value);
}

export function planLoanReminders(
  candidates: LoanReminderCandidate[],
  adminIds: string[],
  evaluatedAt: Date,
) {
  const reminders: PlannedLoanReminder[] = [];
  let dueSoonLoans = 0;
  let overdueLoans = 0;

  for (const loan of candidates) {
    const stage = loanReminderStage(loan.dueAt, evaluatedAt);
    if (!stage) continue;

    const deadline = formatLoanDeadline(loan.dueAt);
    const eventKey = loanReminderEventKey(loan.id, stage);
    const actionUrl = `/app/loans/${loan.id}`;
    if (stage === "DUE_SOON") {
      dueSoonLoans += 1;
      reminders.push({
        recipientId: loan.requesterId,
        loanId: loan.id,
        stage,
        eventKey,
        title: "Batas pengembalian alat mendekat",
        body: `Batas pengembalian alat Anda adalah ${deadline}. Pastikan alat dikembalikan tepat waktu.`,
        actionUrl,
      });
      continue;
    }

    overdueLoans += 1;
    reminders.push({
      recipientId: loan.requesterId,
      loanId: loan.id,
      stage,
      eventKey,
      title: "Peminjaman alat melewati batas",
      body: `Batas pengembalian alat Anda terlewati pada ${deadline}. Segera hubungi Admin untuk proses pengembalian.`,
      actionUrl,
    });
    for (const adminId of adminIds) {
      reminders.push({
        recipientId: adminId,
        loanId: loan.id,
        stage,
        eventKey,
        title: "Peminjaman alat terlambat",
        body: `Satu peminjaman alat melewati batas pengembalian sejak ${deadline}. Tinjau detail untuk tindak lanjut.`,
        actionUrl,
      });
    }
  }

  return { reminders, dueSoonLoans, overdueLoans };
}
