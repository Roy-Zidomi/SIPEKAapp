import { labelOf, loanStatusLabels } from "@/lib/labels";

export function LoanStatusBadge({ status }: { status: string }) {
  return <span className="status-chip">{labelOf(loanStatusLabels, status)}</span>;
}
