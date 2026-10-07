import type { LoanDeadlineState } from "@/modules/loans/reminder-policy";

const presentation: Record<LoanDeadlineState, { label: string; className: string }> = {
  NORMAL: { label: "Tenggat aman", className: "badge-success" },
  DUE_SOON: { label: "Jatuh tempo 48 jam", className: "badge-warning" },
  OVERDUE: { label: "Terlambat", className: "badge-danger" },
};

export function LoanDeadlineBadge({ state }: { state: LoanDeadlineState | null }) {
  if (!state) return null;

  const item = presentation[state];
  return <span className={`badge ${item.className}`}>{item.label}</span>;
}
