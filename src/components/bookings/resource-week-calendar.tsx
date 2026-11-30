"use client";

import { CalendarBlank } from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";

import { addCalendarDays, calendarWeekday, campusDayAndMinutes, campusLocalToIso } from "@/lib/format/datetime";
import { getApi } from "@/lib/http/client";

type Slot = { kind: "BOOKED" | "PENDING" | "BLACKOUT"; starts_at: string; ends_at: string; is_mine: boolean; note: string | null };
type Schedule = {
  resource: { id: string; name: string; min_duration_minutes: number; max_duration_minutes: number; lead_time_minutes: number };
  week_start: string;
  rules: Array<{ day_of_week: number; opens_at: string; closes_at: string }>;
  slots: Slot[];
};

const hourHeight = 40;
const weekdayFormat = new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const longDayFormat = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const rangeFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}.${String(minutes % 60).padStart(2, "0")}`;
const localValue = (day: string, minutes: number) => `${day}T${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

const slotStyles: Record<Slot["kind"], string> = {
  BOOKED: "border-[var(--accent-solid-hover)] bg-[var(--accent-solid)] text-[var(--on-accent)]",
  PENDING: "border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--warning-text)]",
  BLACKOUT: "border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger-text)]",
};
const slotLabels: Record<Slot["kind"], string> = { BOOKED: "Terisi", PENDING: "Menunggu persetujuan", BLACKOUT: "Ditutup" };

/** A Monday-to-Sunday view of one resource in campus time. With `onPick`, free hours become buttons that fill the booking form. */
export function ResourceWeekCalendar({ resourceId, onPick }: {
  resourceId: string;
  /** Receives `datetime-local` values in campus time and a readable description of the slot. */
  onPick?: (startsAt: string, endsAt: string, description: string) => void;
}) {
  const [week, setWeek] = useState<string>();
  // The last response, keyed by what was asked; a different key means a request is in flight.
  const [result, setResult] = useState<{ key: string; schedule?: Schedule; error?: string; loadedAt?: number }>();
  const requestKey = `${resourceId}:${week ?? ""}`;
  const loading = result?.key !== requestKey;
  const schedule = result?.schedule?.resource.id === resourceId ? result.schedule : undefined;
  const error = result?.key === requestKey ? result.error : undefined;
  const now = result?.loadedAt;

  useEffect(() => {
    if (!resourceId) return;
    let cancelled = false;
    getApi<Schedule>(`/api/v1/bookable-resources/${resourceId}/schedule${week ? `?week=${week}` : ""}`)
      .then((data) => { if (!cancelled) setResult({ key: requestKey, schedule: data, loadedAt: Date.now() }); })
      .catch((caught) => {
        if (!cancelled) setResult((current) => ({ ...current, key: requestKey, error: caught instanceof Error ? caught.message : "Jadwal gagal dimuat." }));
      });
    return () => { cancelled = true; };
  }, [resourceId, week, requestKey]);

  const view = useMemo(() => {
    if (!schedule) return null;
    const days = Array.from({ length: 7 }, (_, index) => addCalendarDays(schedule.week_start, index));
    const opening = schedule.rules.map((rule) => toMinutes(rule.opens_at));
    const closing = schedule.rules.map((rule) => toMinutes(rule.closes_at));
    const startHour = opening.length ? Math.floor(Math.min(...opening) / 60) : 7;
    const endHour = closing.length ? Math.ceil(Math.max(...closing) / 60) : 21;
    const pieces = days.map((day) => schedule.slots.flatMap((slot) => {
      const start = campusDayAndMinutes(slot.starts_at);
      const end = campusDayAndMinutes(slot.ends_at);
      if (end.day < day || start.day > day || (end.day === day && end.minutes === 0 && start.day !== day)) return [];
      const from = start.day === day ? start.minutes : 0;
      const to = end.day === day ? end.minutes : 24 * 60;
      return [{ slot, from, to }];
    }));
    return { days, startHour, endHour, pieces };
  }, [schedule]);

  function ruleFor(day: string) {
    return schedule?.rules.find((rule) => rule.day_of_week === calendarWeekday(day));
  }

  function freeStart(day: string, minutes: number, length: number) {
    const rule = ruleFor(day);
    if (!rule || !view || now === undefined || !schedule) return false;
    if (minutes < toMinutes(rule.opens_at) || minutes + length > toMinutes(rule.closes_at)) return false;
    if (Date.parse(campusLocalToIso(localValue(day, minutes))) < now + schedule.resource.lead_time_minutes * 60_000) return false;
    const index = view.days.indexOf(day);
    // Pending requests do not block a request, but one-click picks steer people to slots nobody asked for.
    return !view.pieces[index].some((piece) => piece.from < minutes + length && piece.to > minutes);
  }

  if (!resourceId) return null;
  const pickLength = schedule ? Math.min(Math.max(60, schedule.resource.min_duration_minutes), schedule.resource.max_duration_minutes) : 60;

  return <section aria-label="Jadwal mingguan" className="grid gap-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="card-title"><CalendarBlank aria-hidden="true" className="card-title-icon" size={18} />Jadwal {schedule?.resource.name ?? ""}</h3>
        {schedule ? <p className="text-sm text-[var(--foreground-muted)]">{rangeFormat.format(asDate(schedule.week_start))} – {rangeFormat.format(asDate(addCalendarDays(schedule.week_start, 6)))}, WIB</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="button button-secondary button-compact" disabled={!schedule || loading} type="button" onClick={() => schedule && setWeek(addCalendarDays(schedule.week_start, -7))}>Minggu sebelumnya</button>
        <button className="button button-secondary button-compact" disabled={loading} type="button" onClick={() => setWeek(undefined)}>Minggu ini</button>
        <button className="button button-secondary button-compact" disabled={!schedule || loading} type="button" onClick={() => schedule && setWeek(addCalendarDays(schedule.week_start, 7))}>Minggu berikutnya</button>
      </div>
    </div>
    <div className="flex flex-wrap gap-3 text-xs text-[var(--foreground-muted)]">
      {(Object.keys(slotLabels) as Slot["kind"][]).map((kind) => <span className="inline-flex items-center gap-1.5" key={kind}><span aria-hidden className={`h-3 w-3 rounded-sm border ${slotStyles[kind]}`} />{slotLabels[kind]}</span>)}
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className="calendar-closed h-3 w-3 rounded-sm border border-[var(--border)]" />Di luar jam operasional</span>
      {onPick ? <span>Klik jam kosong untuk mengisi waktu booking.</span> : null}
    </div>
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    {!view ? <div aria-busy="true" className="skeleton h-72" /> : <div aria-busy={loading} className={`overflow-x-auto rounded-[var(--radius-control)] border border-[var(--border)] ${loading ? "opacity-60" : ""}`}>
      <div className="grid min-w-[42rem]" style={{ gridTemplateColumns: "3rem repeat(7, minmax(0, 1fr))" }}>
        <div className="border-b border-[var(--border)] bg-[var(--surface-muted)]" />
        {view.days.map((day) => <div className="border-b border-l border-[var(--border)] bg-[var(--surface-muted)] px-2 py-2 text-center text-xs font-semibold" key={day}>{weekdayFormat.format(asDate(day))}</div>)}
        <div className="relative" style={{ height: (view.endHour - view.startHour) * hourHeight }}>
          {Array.from({ length: view.endHour - view.startHour }, (_, index) => <span className="absolute right-1.5 -translate-y-1/2 text-[0.65rem] text-[var(--foreground-muted)]" key={index} style={{ top: index * hourHeight }}>{index ? clock((view.startHour + index) * 60) : ""}</span>)}
        </div>
        {view.days.map((day, index) => {
          const rule = ruleFor(day);
          const top = (minutes: number) => ((minutes - view.startHour * 60) / 60) * hourHeight;
          const height = (view.endHour - view.startHour) * hourHeight;
          return <div className="calendar-day relative border-l border-[var(--border)]" key={day} style={{ height, backgroundSize: `100% ${hourHeight}px` }}>
            {!rule ? <div className="calendar-closed absolute inset-0 grid place-items-center text-xs text-[var(--foreground-muted)]">Tutup</div> : <>
              <div className="calendar-closed absolute inset-x-0 top-0" style={{ height: Math.max(0, top(toMinutes(rule.opens_at))) }} />
              <div className="calendar-closed absolute inset-x-0 bottom-0" style={{ top: Math.min(height, top(toMinutes(rule.closes_at))) }} />
            </>}
            {onPick && !loading ? Array.from({ length: view.endHour - view.startHour }, (_, hour) => {
              const minutes = (view.startHour + hour) * 60;
              if (!freeStart(day, minutes, pickLength)) return null;
              return <button
                aria-label={`Pilih ${longDayFormat.format(asDate(day))} pukul ${clock(minutes)} sampai ${clock(minutes + pickLength)}`}
                className="calendar-free absolute inset-x-0.5 rounded-sm"
                key={hour}
                style={{ top: top(minutes) + 1, height: hourHeight - 2 }}
                type="button"
                onClick={() => onPick(localValue(day, minutes), localValue(day, minutes + pickLength), `${longDayFormat.format(asDate(day))} pukul ${clock(minutes)}–${clock(minutes + pickLength)} WIB`)}
              />;
            }) : null}
            {view.pieces[index].map(({ slot, from, to }) => {
              const clampedFrom = Math.max(from, view.startHour * 60);
              const clampedTo = Math.min(to, view.endHour * 60);
              if (clampedTo <= clampedFrom) return null;
              return <div
                className={`pointer-events-none absolute inset-x-1 overflow-hidden rounded-md border px-1.5 py-0.5 text-[0.7rem] leading-tight ${slotStyles[slot.kind]} ${slot.is_mine ? "outline-2 outline-offset-1 outline-[var(--foreground)]" : ""}`}
                key={`${slot.kind}-${slot.starts_at}`}
                style={{ top: top(clampedFrom), height: Math.max(18, top(clampedTo) - top(clampedFrom)) }}
                title={`${slotLabels[slot.kind]}${slot.is_mine ? " (milik Anda)" : ""} ${clock(from)}–${clock(to)}${slot.note ? `: ${slot.note}` : ""}`}
              >{clock(from)}–{clock(to)}{slot.is_mine ? " · Anda" : ""}</div>;
            })}
          </div>;
        })}
      </div>
    </div>}
    {schedule ? <ul className="sr-only">
      {schedule.slots.length ? schedule.slots.map((slot) => <li key={`${slot.kind}-${slot.starts_at}`}>{slotLabels[slot.kind]}{slot.is_mine ? ", milik Anda" : ""}: {longDayFormat.format(asDate(campusDayAndMinutes(slot.starts_at).day))} {clock(campusDayAndMinutes(slot.starts_at).minutes)} sampai {clock(campusDayAndMinutes(slot.ends_at).minutes)}{slot.note ? `, ${slot.note}` : ""}</li>) : <li>Belum ada jadwal terisi minggu ini.</li>}
    </ul> : null}
  </section>;
}
