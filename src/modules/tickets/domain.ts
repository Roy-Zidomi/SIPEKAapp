export const ticketStatuses = [
  "SUBMITTED",
  "NEED_INFORMATION",
  "TRIAGED",
  "ASSIGNED",
  "IN_PROGRESS",
  "WAITING",
  "RESOLVED",
  "CLOSED",
  "REJECTED",
  "CANCELLED",
] as const;

export type TicketStatus = (typeof ticketStatuses)[number];

export const roles = ["REPORTER", "COORDINATOR", "TECHNICIAN", "ADMIN"] as const;
export type Role = (typeof roles)[number];

export const transitionGraph: Readonly<Record<TicketStatus, readonly TicketStatus[]>> = {
  SUBMITTED: ["NEED_INFORMATION", "TRIAGED", "REJECTED", "CANCELLED"],
  NEED_INFORMATION: ["SUBMITTED", "CANCELLED"],
  TRIAGED: ["ASSIGNED", "CANCELLED"],
  ASSIGNED: ["IN_PROGRESS", "ASSIGNED", "CANCELLED"],
  IN_PROGRESS: ["WAITING", "RESOLVED", "ASSIGNED", "CANCELLED"],
  WAITING: ["IN_PROGRESS", "ASSIGNED", "CANCELLED"],
  RESOLVED: ["CLOSED", "IN_PROGRESS"],
  CLOSED: [],
  REJECTED: [],
  CANCELLED: [],
};

export type TicketAction =
  | "CREATE"
  | "REQUEST_INFORMATION"
  | "SUPPLY_INFORMATION"
  | "TRIAGE"
  | "REJECT"
  | "ASSIGN"
  | "START"
  | "WAIT"
  | "RESUME"
  | "ADD_WORK_LOG"
  | "SUBMIT_RESOLUTION"
  | "VERIFY_RESOLUTION"
  | "CANCEL";

const actionRoles: Readonly<Record<TicketAction, readonly Role[]>> = {
  CREATE: ["REPORTER"],
  REQUEST_INFORMATION: ["COORDINATOR"],
  SUPPLY_INFORMATION: ["REPORTER"],
  TRIAGE: ["COORDINATOR"],
  REJECT: ["COORDINATOR"],
  ASSIGN: ["COORDINATOR"],
  START: ["TECHNICIAN", "COORDINATOR"],
  WAIT: ["TECHNICIAN", "COORDINATOR"],
  RESUME: ["TECHNICIAN", "COORDINATOR"],
  ADD_WORK_LOG: ["TECHNICIAN", "COORDINATOR"],
  SUBMIT_RESOLUTION: ["TECHNICIAN", "COORDINATOR"],
  VERIFY_RESOLUTION: ["COORDINATOR"],
  CANCEL: ["REPORTER", "COORDINATOR"],
};

/** PRD FR-014: a reporter may cancel their own report until someone is assigned. */
const reporterCancellableStatuses: readonly string[] = ["SUBMITTED", "NEED_INFORMATION", "TRIAGED"] satisfies readonly TicketStatus[];

export function reporterCanCancel(status: string): boolean {
  return reporterCancellableStatuses.includes(status);
}

export function canTransition(from: TicketStatus, to: TicketStatus): boolean {
  return transitionGraph[from].includes(to);
}

export function canPerform(role: Role, action: TicketAction): boolean {
  return actionRoles[action].includes(role);
}

export function assertTransition(from: TicketStatus, to: TicketStatus): void {
  if (!canTransition(from, to)) {
    throw new DomainRuleError("INVALID_TICKET_TRANSITION", `Transisi ${from} ke ${to} tidak diizinkan.`);
  }
}

export function assertExpectedVersion(actual: number, expected: number): void {
  if (!Number.isInteger(expected) || expected < 1 || actual !== expected) {
    throw new DomainRuleError(
      "VERSION_CONFLICT",
      "Data sudah berubah. Muat ulang sebelum mencoba kembali.",
    );
  }
}

export class DomainRuleError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "DomainRuleError";
  }
}
