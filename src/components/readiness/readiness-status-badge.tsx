import { readinessStatusLabels, type ReadinessStatus } from "@/modules/readiness/domain";

const styles: Record<ReadinessStatus, string> = {
  READY: "badge-success",
  LIMITED: "badge-warning",
  NOT_READY: "badge-danger",
  NOT_CHECKED: "badge-info",
};

export function ReadinessStatusBadge({ status }: { status: string }) {
  const normalized = status in readinessStatusLabels ? status as ReadinessStatus : "NOT_CHECKED";
  return <span className={`badge ${styles[normalized]}`}>{readinessStatusLabels[normalized]}</span>;
}
