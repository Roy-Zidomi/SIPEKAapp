import { formatDurationHours } from "@/modules/analytics/domain";

// Where a ticket stands against the target resolution time of its priority.
// The due time is a snapshot on the ticket (tickets.target_due_at), taken when
// it gets a priority, so later rule changes never move it.

export type TargetState = "NONE" | "UNSET" | "ON_TRACK" | "DUE_SOON" | "OVERDUE" | "MET" | "MISSED";

export const targetStateLabels: Record<TargetState, string> = {
  NONE: "Tanpa target",
  UNSET: "Target ditentukan setelah triage",
  ON_TRACK: "Sesuai target",
  DUE_SOON: "Mendekati batas",
  OVERDUE: "Melewati target",
  MET: "Selesai tepat waktu",
  MISSED: "Selesai terlambat",
};

export const targetStateBadges: Record<TargetState, string> = {
  NONE: "badge-info",
  UNSET: "badge-info",
  ON_TRACK: "badge-success",
  DUE_SOON: "badge-warning",
  OVERDUE: "badge-danger",
  MET: "badge-success",
  MISSED: "badge-danger",
};

/** The last quarter of the window, so a 4-hour target warns in its final hour and a 3-day one in its final ~18 hours. */
const dueSoonShare = 0.25;

function time(value: Date | string | null | undefined) {
  if (!value) return null;
  const parsed = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

export function targetState(input: {
  status: string;
  submittedAt: Date | string;
  targetAt: Date | string | null | undefined;
  closedAt?: Date | string | null;
  now?: Date;
}): TargetState {
  if (input.status === "REJECTED" || input.status === "CANCELLED") return "NONE";
  const target = time(input.targetAt);
  if (target === null) return "UNSET";
  if (input.status === "CLOSED") {
    const closed = time(input.closedAt);
    return closed !== null && closed <= target ? "MET" : "MISSED";
  }
  const now = (input.now ?? new Date()).getTime();
  if (now > target) return "OVERDUE";
  const submitted = time(input.submittedAt) ?? now;
  return target - now <= (target - submitted) * dueSoonShare ? "DUE_SOON" : "ON_TRACK";
}

/** "tersisa 5 jam" or "terlambat 2 hari" for an open ticket; empty once it is finished. */
export function targetDistance(targetAt: Date | string | null | undefined, now = new Date()): string {
  const target = time(targetAt);
  if (target === null) return "";
  const hours = Math.abs(target - now.getTime()) / 3_600_000;
  return target >= now.getTime() ? `tersisa ${formatDurationHours(hours)}` : `terlambat ${formatDurationHours(hours)}`;
}

export type PriorityTarget = { priority: string; target_hours: number | null; target_working_days: number | null };

/** "4 jam" or "3 hari kerja". */
export function describeTarget(target: Pick<PriorityTarget, "target_hours" | "target_working_days">): string {
  return target.target_hours !== null ? `${target.target_hours} jam` : `${target.target_working_days} hari kerja`;
}

/** A campus day off that working-day targets skip, besides Saturday and Sunday. */
export type ServiceHoliday = { holiday_date: string; name: string };
