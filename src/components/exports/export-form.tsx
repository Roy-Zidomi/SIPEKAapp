"use client";

import { useState, type FormEvent } from "react";

import { campusDayAndMinutes, monthRange } from "@/lib/format/datetime";

type ErrorEnvelope = { error?: { message?: string } };

/**
 * Downloads one CSV export. The file is fetched rather than linked so a refusal
 * (a period that is too long, too many rows) shows here as a message instead of
 * as a JSON page in a new tab.
 */
export function ExportForm({ dataset, defaultFrom, defaultTo, categories }: {
  dataset: string;
  defaultFrom: string;
  defaultTo: string;
  categories?: Record<string, string>;
}) {
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  function selectMonth(offset: number) {
    const range = monthRange(campusDayAndMinutes(new Date()).day, offset);
    setFrom(range.from);
    setTo(range.to);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const params = new URLSearchParams({ from, to, delimiter: String(form.get("delimiter") ?? "semicolon") });
    const category = String(form.get("category") ?? "");
    if (category) params.set("category", category);
    setPending(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const response = await fetch(`/api/v1/exports/${dataset}?${params}`, { cache: "no-store" });
      if (!response.ok) {
        const body = await response.json().catch(() => undefined) as ErrorEnvelope | undefined;
        setError(body?.error?.message ?? "Ekspor gagal dibuat. Coba kembali beberapa saat lagi.");
        return;
      }
      const filename = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? `sipeka-${dataset}.csv`;
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
      setNotice(`${filename} diunduh.`);
    } catch {
      setError("Koneksi ke server terputus. Periksa jaringan lalu coba kembali.");
    } finally {
      setPending(false);
    }
  }

  return <form className="grid gap-4" onSubmit={submit}>
    {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    {notice ? <p className="alert alert-info" role="status">{notice}</p> : null}
    <div className="flex flex-wrap gap-2">
      <button className="button button-secondary button-compact" onClick={() => selectMonth(0)} type="button">Bulan ini</button>
      <button className="button button-secondary button-compact" onClick={() => selectMonth(-1)} type="button">Bulan lalu</button>
    </div>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div><label className="form-label" htmlFor={`${dataset}-from`}>Dari tanggal</label><input className="form-control" id={`${dataset}-from`} max={to} onChange={(event) => setFrom(event.target.value)} required type="date" value={from} /></div>
      <div><label className="form-label" htmlFor={`${dataset}-to`}>Sampai tanggal</label><input className="form-control" id={`${dataset}-to`} min={from} onChange={(event) => setTo(event.target.value)} required type="date" value={to} /></div>
      <div><label className="form-label" htmlFor={`${dataset}-delimiter`}>Format</label><select className="form-control" defaultValue="semicolon" id={`${dataset}-delimiter`} name="delimiter"><option value="semicolon">Excel (titik koma)</option><option value="comma">CSV standar (koma)</option></select></div>
      {categories ? <div><label className="form-label" htmlFor={`${dataset}-category`}>Kategori</label><select className="form-control" defaultValue="" id={`${dataset}-category`} name="category"><option value="">Semua kategori</option>{Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div> : null}
    </div>
    <button className="button button-primary justify-self-start" disabled={pending} type="submit">{pending ? "Menyiapkan..." : "Unduh CSV"}</button>
  </form>;
}
