"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { useConfirm } from "@/components/ui/confirm-dialog";
import { calendarWeekday, formatCalendarDay } from "@/lib/format/datetime";
import { mutateApi } from "@/lib/http/client";
import { showFieldErrors } from "@/lib/http/field-errors";
import type { ServiceHoliday } from "@/modules/tickets/targets";

function isWeekend(day: string) {
  const weekday = calendarWeekday(day);
  return weekday === 0 || weekday === 6;
}

export function ServiceHolidays({ upcoming, past, earliest, latest }: {
  upcoming: ServiceHoliday[];
  past: ServiceHoliday[];
  earliest: string;
  latest: string;
}) {
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const holiday = await mutateApi<ServiceHoliday>("/api/v1/admin/service-holidays", {
        holiday_date: form.get("holiday_date"),
        name: form.get("name"),
      });
      setNotice(`${formatCalendarDay(holiday.holiday_date)} dicatat sebagai hari libur. Target hari kerja yang dihitung mulai sekarang melewati tanggal ini.`);
      formElement.reset();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Hari libur gagal disimpan.");
      showFieldErrors(formElement, caught);
    } finally {
      setPending(false);
    }
  }

  async function remove(holiday: ServiceHoliday) {
    const day = formatCalendarDay(holiday.holiday_date);
    if (!(await confirm({
      title: `Hapus hari libur ${day}?`,
      body: "Tanggal ini kembali dihitung sebagai hari kerja untuk target yang dihitung setelahnya. Tenggat laporan yang sudah berjalan tidak berubah.",
      confirmLabel: "Hapus hari libur",
      tone: "danger",
    }))) return;
    setPending(true);
    setError(undefined);
    setNotice(undefined);
    try {
      await mutateApi(`/api/v1/admin/service-holidays/${holiday.holiday_date}`, undefined, "DELETE");
      setNotice(`Hari libur ${day} dihapus.`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Hari libur gagal dihapus.");
    } finally {
      setPending(false);
    }
  }

  return <div className="grid gap-5">
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    {notice ? <p className="alert alert-info" role="status">{notice}</p> : null}
    {upcoming.length ? <ul aria-label="Hari libur mendatang" className="divide-y divide-[var(--border)] rounded-[var(--radius-control)] border border-[var(--border)]">
      {upcoming.map((holiday) => <li className="flex flex-wrap items-center justify-between gap-3 p-4" key={holiday.holiday_date}>
        <div>
          <p className="font-semibold">{formatCalendarDay(holiday.holiday_date)}</p>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">{holiday.name}{isWeekend(holiday.holiday_date) ? " · akhir pekan, tidak mengubah hitungan hari kerja" : ""}</p>
        </div>
        <button aria-label={`Hapus hari libur ${formatCalendarDay(holiday.holiday_date)}`} className="button button-secondary button-compact" disabled={pending} onClick={() => void remove(holiday)} type="button">Hapus</button>
      </li>)}
    </ul> : <p className="text-sm text-[var(--foreground-muted)]">Belum ada hari libur mendatang. Target hari kerja hanya melewati Sabtu dan Minggu.</p>}

    <form className="grid gap-4 rounded-[var(--radius-control)] border border-[var(--border)] p-4" onSubmit={add}>
      <h3 className="font-semibold">Tambah hari libur</h3>
      <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
        <div><label className="form-label" htmlFor="holiday-date">Tanggal</label><input className="form-control" id="holiday-date" max={latest} min={earliest} name="holiday_date" required type="date" /></div>
        <div><label className="form-label" htmlFor="holiday-name">Keterangan</label><input className="form-control" id="holiday-name" maxLength={120} minLength={3} name="name" placeholder="Contoh: Hari Raya Natal" required /></div>
      </div>
      <button className="button button-primary justify-self-start" disabled={pending} type="submit">{pending ? "Menyimpan..." : "Tambah hari libur"}</button>
    </form>

    {past.length ? <details><summary className="cursor-pointer text-sm font-semibold text-[var(--accent-strong)]">Hari libur yang sudah lewat ({past.length})</summary><ul className="mt-3 grid gap-2 text-sm text-[var(--foreground-muted)]">{past.map((holiday) => <li key={holiday.holiday_date}>{formatCalendarDay(holiday.holiday_date)} · {holiday.name}</li>)}</ul></details> : null}
    {confirmDialog}
  </div>;
}
