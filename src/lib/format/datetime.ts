// Every time shown or entered in SIPEKA is campus time, whatever the zone of
// the server (UTC on Vercel) or of the user's device.
export const campusTimeZone = "Asia/Jakarta";

const dateTimeFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: campusTimeZone });
const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: campusTimeZone });
const longDateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: campusTimeZone });

function toDate(value: unknown): Date | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** "9 Okt 2026, 08.30" in campus time; `empty` when there is no valid value. */
export function formatDateTime(value: unknown, empty = "-"): string {
  const date = toDate(value);
  return date ? dateTimeFormat.format(date) : empty;
}

/** "9 Okt 2026" in campus time. */
export function formatDate(value: unknown, empty = "-"): string {
  const date = toDate(value);
  return date ? dateFormat.format(date) : empty;
}

/** "9 Oktober 2026" in campus time. */
export function formatLongDate(value: unknown, empty = "-"): string {
  const date = toDate(value);
  return date ? longDateFormat.format(date) : empty;
}

function zoneOffsetMs(instant: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((item) => item.type === type)?.value);
  const zoned = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"));
  return zoned - (instant - (instant % 1000));
}

/**
 * Converts a `datetime-local` value such as "2026-10-09T08:30", which carries no
 * zone, into an ISO instant read as campus time. `new Date(value)` would read
 * it in the device's zone and shift bookings made from outside WIB.
 */
export function campusLocalToIso(value: FormDataEntryValue | string | null, timeZone = campusTimeZone): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(value ?? ""));
  if (!match) return "";
  const [, year, month, day, hour, minute, second = "0"] = match;
  const wallClock = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second));
  // Two passes settle the offset for zones whose offset changes around the wall-clock time.
  const firstGuess = wallClock - zoneOffsetMs(wallClock, timeZone);
  return new Date(wallClock - zoneOffsetMs(firstGuess, timeZone)).toISOString();
}
