import { bookingStatusLabels, type BookingStatus } from "@/modules/bookings/domain";

const styles: Record<BookingStatus, string> = {
  PENDING_APPROVAL: "badge-warning",
  APPROVED: "badge-success",
  REJECTED: "badge-danger",
  CANCELLED: "badge-danger",
  CHECKED_IN: "badge-info",
  COMPLETED: "badge-success",
  NO_SHOW: "badge-warning",
  EXPIRED: "badge-danger",
};

export function BookingStatusBadge({ status }: { status: string }) {
  const normalized = status in bookingStatusLabels ? status as BookingStatus : "PENDING_APPROVAL";
  return <span className={`badge ${styles[normalized]}`}>{bookingStatusLabels[normalized]}</span>;
}
