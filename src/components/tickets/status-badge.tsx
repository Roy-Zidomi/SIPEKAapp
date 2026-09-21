const labels: Record<string, string> = {
  SUBMITTED: "Dikirim", NEED_INFORMATION: "Perlu informasi", TRIAGED: "Ditriage", ASSIGNED: "Ditugaskan",
  IN_PROGRESS: "Dikerjakan", WAITING: "Menunggu", RESOLVED: "Menunggu verifikasi", CLOSED: "Ditutup",
  REJECTED: "Ditolak", CANCELLED: "Dibatalkan",
};

export function StatusBadge({ status }: { status: string }) {
  const tone = status === "CLOSED" ? "success" : ["REJECTED", "CANCELLED"].includes(status) ? "danger" : status === "WAITING" ? "warning" : "info";
  return <span className={`badge badge-${tone}`}>{labels[status] ?? status}</span>;
}
