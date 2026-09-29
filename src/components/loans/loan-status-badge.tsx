const labels: Record<string, string> = {
  PENDING_APPROVAL: "Menunggu persetujuan",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
  CANCELLED: "Dibatalkan",
  ON_LOAN: "Sedang dipinjam",
  RETURNED: "Dikembalikan",
  RETURNED_WITH_ISSUE: "Kembali dengan temuan",
};

export function LoanStatusBadge({ status }: { status: string }) {
  return <span className="status-chip">{labels[status] ?? status.replaceAll("_", " ")}</span>;
}
