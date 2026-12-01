export type UnavailableReason = "INVALID_RANGE" | "DURATION" | "MULTI_DAY" | "CLOSED_DAY" | "OUTSIDE_HOURS" | "BLACKOUT" | "BOOKED";

const dayNames = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

/** "30 menit", "4 jam", "1 jam 30 menit". */
export function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} menit`;
  return rest ? `${hours} jam ${rest} menit` : `${hours} jam`;
}

const clock = (value: string) => value.replace(":", ".");

/** Why a room cannot be booked for the requested time, in words the requester can act on. */
export function describeUnavailable(
  resource: {
    unavailable_reason?: UnavailableReason | null;
    min_duration_minutes: number;
    max_duration_minutes: number;
    day_opens_at?: string | null;
    day_closes_at?: string | null;
    day_of_week?: number | null;
  },
  requestedMinutes: number,
): string | null {
  switch (resource.unavailable_reason) {
    case "INVALID_RANGE":
      return "Waktu selesai harus setelah waktu mulai.";
    case "DURATION":
      return requestedMinutes > resource.max_duration_minutes
        ? `Durasi ${formatDuration(requestedMinutes)} melebihi batas ruang ini, maksimal ${formatDuration(resource.max_duration_minutes)}.`
        : `Durasi ${formatDuration(requestedMinutes)} kurang dari batas ruang ini, minimal ${formatDuration(resource.min_duration_minutes)}.`;
    case "MULTI_DAY":
      return "Booking harus mulai dan selesai pada hari yang sama.";
    case "CLOSED_DAY":
      return `Ruang ini tutup pada hari ${dayNames[resource.day_of_week ?? 0] ?? "tersebut"}.`;
    case "OUTSIDE_HOURS":
      return resource.day_opens_at && resource.day_closes_at
        ? `Di luar jam operasional hari itu, ${clock(resource.day_opens_at)}–${clock(resource.day_closes_at)} WIB.`
        : "Di luar jam operasional ruang ini.";
    case "BLACKOUT":
      return "Ruang ditutup sementara pada waktu tersebut. Lihat alasannya di jadwal.";
    case "BOOKED":
      return "Sudah dibooking pada waktu tersebut. Pilih jam kosong di jadwal.";
    default:
      return null;
  }
}
