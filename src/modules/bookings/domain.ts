export const bookingStatuses = [
  "PENDING_APPROVAL", "APPROVED", "REJECTED", "CANCELLED", "CHECKED_IN", "COMPLETED", "NO_SHOW", "EXPIRED",
] as const;

export type BookingStatus = (typeof bookingStatuses)[number];

export const bookingStatusLabels: Record<BookingStatus, string> = {
  PENDING_APPROVAL: "Menunggu persetujuan",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
  CANCELLED: "Dibatalkan",
  CHECKED_IN: "Sedang digunakan",
  COMPLETED: "Selesai",
  NO_SHOW: "Tidak hadir",
  EXPIRED: "Kedaluwarsa",
};
