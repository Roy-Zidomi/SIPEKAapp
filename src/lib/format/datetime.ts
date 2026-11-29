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

const partsFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: campusTimeZone,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** The campus calendar day ("2026-10-09") and minutes after midnight of an instant. */
export function campusDayAndMinutes(value: Date | string): { day: string; minutes: number } {
  const parts = partsFormat.formatToParts(value instanceof Date ? value : new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "00";
  return { day: `${part("year")}-${part("month")}-${part("day")}`, minutes: Number(part("hour")) * 60 + Number(part("minute")) };
}

/** A calendar day such as "2026-10-09"; impossible dates like "2026-02-31" are refused. */
export function isCalendarDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** First and last day of the month containing `day`, moved by `offset` months ("2026-10-09", -1 → September). */
export function monthRange(day: string, offset = 0): { from: string; to: string } {
  const [year, month] = day.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 10);
  const next = new Date(Date.UTC(year, month + offset, 1)).toISOString().slice(0, 10);
  return { from: start, to: addCalendarDays(next, -1) };
}

/** Adds whole days to a calendar day string ("2026-10-09" + 3 = "2026-10-12"). */
export function addCalendarDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// A calendar day carries no time, so it is formatted at UTC midnight in UTC.
const calendarDayFormat = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** "Jumat, 25 Desember 2026" for the calendar day "2026-12-25"; anything else is returned as given. */
export function formatCalendarDay(day: string): string {
  return isCalendarDay(day) ? calendarDayFormat.format(new Date(`${day}T00:00:00Z`)) : day;
}

/** Day of week of a calendar day string, 0 = Sunday as in PostgreSQL `extract(dow)`. */
export function calendarWeekday(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

/** The Monday that starts the campus week containing the instant. */
export function campusWeekStart(value: Date | string = new Date()): string {
  const { day } = campusDayAndMinutes(value);
  return addCalendarDays(day, -((calendarWeekday(day) + 6) % 7));
}

const shortDateTimeFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: campusTimeZone });

/** "9 Okt, 14.41" in campus time, for compact timelines. */
export function formatShortDateTime(value: unknown, empty = "-"): string {
  const date = toDate(value);
  return date ? shortDateTimeFormat.format(date) : empty;
}

/** The `datetime-local` value ("2026-10-09T14:30") of an instant in campus time. */
export function campusLocalValue(value: Date | string): string {
  const { day, minutes } = campusDayAndMinutes(value);
  return `${day}T${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
