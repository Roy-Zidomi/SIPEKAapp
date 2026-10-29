import { addCalendarDays, campusDayAndMinutes, campusLocalToIso, isCalendarDay, monthRange } from "@/lib/format/datetime";
import { ApiError, type FieldErrors } from "@/lib/http/api-error";

/** Longest export: one year of campus days, the span of an annual report. */
export const maxExportDays = 366;

export function currentCampusMonth(now = new Date()) {
  return monthRange(campusDayAndMinutes(now).day);
}

export type ExportPeriod = {
  /** Campus calendar days, both included. */
  from: string;
  to: string;
  /** The same period as instants: [start of `from`, start of the day after `to`). */
  startsAt: string;
  endsAt: string;
};

/** The export period from `?from=&to=`; without them, the current campus month. */
export function parseExportPeriod(params: URLSearchParams, now = new Date()): ExportPeriod {
  const fallback = currentCampusMonth(now);
  const from = params.get("from") || fallback.from;
  const to = params.get("to") || fallback.to;
  const errors: FieldErrors = {};
  if (!isCalendarDay(from)) errors.from = ["Tanggal awal tidak valid."];
  if (!isCalendarDay(to)) errors.to = ["Tanggal akhir tidak valid."];
  if (!errors.from && !errors.to) {
    const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
    if (days < 1) errors.to = ["Tanggal akhir harus sama dengan atau setelah tanggal awal."];
    else if (days > maxExportDays) errors.to = [`Rentang ekspor paling lama ${maxExportDays} hari.`];
  }
  // The message names the problem itself: the export form shows only the message.
  const problems = [...(errors.from ?? []), ...(errors.to ?? [])];
  if (problems.length) throw new ApiError(422, "VALIDATION_ERROR", problems.join(" "), errors);
  return {
    from,
    to,
    startsAt: campusLocalToIso(`${from}T00:00`),
    endsAt: campusLocalToIso(`${addCalendarDays(to, 1)}T00:00`),
  };
}
