import type { Role } from "@/modules/tickets/domain";

// Indonesian labels for enum values shown to users. Booking and readiness
// labels live with their domains; these cover the rest.

export const roleLabels: Record<Role, string> = {
  REPORTER: "Pelapor",
  COORDINATOR: "Koordinator",
  TECHNICIAN: "Teknisi",
  ADMIN: "Administrator",
};

export const ticketStatusLabels: Record<string, string> = {
  SUBMITTED: "Dikirim",
  NEED_INFORMATION: "Perlu informasi",
  TRIAGED: "Ditriage",
  ASSIGNED: "Ditugaskan",
  IN_PROGRESS: "Dikerjakan",
  WAITING: "Menunggu",
  RESOLVED: "Menunggu verifikasi",
  CLOSED: "Ditutup",
  REJECTED: "Ditolak",
  CANCELLED: "Dibatalkan",
};

export const priorityLabels: Record<string, string> = {
  LOW: "Rendah",
  MEDIUM: "Sedang",
  HIGH: "Tinggi",
  CRITICAL: "Kritis",
};

export const workLogTypeLabels: Record<string, string> = {
  INSPECTION: "Inspeksi",
  PROGRESS: "Progres",
  ACTION: "Tindakan",
  WAIT: "Menunggu",
  RESUME: "Dilanjutkan",
  CORRECTION: "Koreksi",
};

export const resolutionStatusLabels: Record<string, string> = {
  PENDING: "Menunggu verifikasi",
  ACCEPTED: "Diterima",
  RETURNED: "Dikembalikan untuk perbaikan",
};

export const loanStatusLabels: Record<string, string> = {
  PENDING_APPROVAL: "Menunggu persetujuan",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
  CANCELLED: "Dibatalkan",
  ON_LOAN: "Sedang dipinjam",
  RETURNED: "Dikembalikan",
  RETURNED_WITH_ISSUE: "Kembali dengan temuan",
  EXPIRED: "Kedaluwarsa",
};

export const loanEventLabels: Record<string, string> = {
  SUBMITTED: "Diajukan",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
  CANCELLED: "Dibatalkan",
  CHECKED_OUT: "Diserahkan",
  RETURN_REPORTED: "Pemohon melaporkan selesai",
  RETURNED: "Dikembalikan",
  EXPIRED: "Kedaluwarsa",
};

export const assetStatusLabels: Record<string, string> = {
  AVAILABLE: "Tersedia",
  RESERVED: "Dipesan",
  ON_LOAN: "Dipinjam",
  MAINTENANCE: "Perawatan",
  RETIRED: "Dihapuskan",
};

export const assetConditionLabels: Record<string, string> = {
  EXCELLENT: "Sangat baik",
  GOOD: "Baik",
  FAIR: "Cukup",
  DAMAGED: "Rusak",
};

/** The label for an enum value; an unknown value is shown as readable text rather than a raw code. */
export function labelOf(labels: Record<string, string>, value: unknown): string {
  const key = String(value ?? "");
  return labels[key] ?? key.replaceAll("_", " ").toLowerCase();
}
