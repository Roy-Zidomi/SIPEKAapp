import { labelOf, ticketStatusLabels } from "@/lib/labels";

export function StatusBadge({ status }: { status: string }) {
  const tone = status === "CLOSED" ? "success" : ["REJECTED", "CANCELLED"].includes(status) ? "danger" : status === "WAITING" ? "warning" : "info";
  return <span className={`badge badge-${tone}`}>{labelOf(ticketStatusLabels, status)}</span>;
}
