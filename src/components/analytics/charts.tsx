import type { Icon } from "@phosphor-icons/react";
import Link from "next/link";

import { analyticsPeriods, type AnalyticsPeriod, type CountItem, type DailyPoint } from "@/modules/analytics/domain";

const dayFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" });
const formatDay = (day: string) => dayFormat.format(new Date(`${day}T00:00:00Z`));

/** Links that switch the analysis period; the current one is marked for assistive technology. */
export function PeriodTabs({ current, basePath }: { current: AnalyticsPeriod; basePath: string }) {
  return <nav aria-label="Periode analisis" className="flex flex-wrap gap-2">
    {analyticsPeriods.map((days) => <Link
      aria-current={days === current ? "page" : undefined}
      className={`button button-compact ${days === current ? "button-primary" : "button-secondary"}`}
      href={`${basePath}?period=${days}`}
      key={days}
      scroll={false}
    >{days} hari</Link>)}
  </nav>;
}

/** One figure with its label and an optional line of context; the icon names what is counted. */
export function StatTile({ label, value, hint, href, icon: IconComponent }: { label: string; value: string | number; hint?: string; href?: string; icon?: Icon }) {
  const content = <>
    <div className="metric-card-head">
      <p className="metric-label">{label}</p>
      {IconComponent ? <span aria-hidden="true" className="icon-chip"><IconComponent size={18} /></span> : null}
    </div>
    <p className="metric-value">{value}</p>
    {hint ? <p className="metric-hint">{hint}</p> : null}
  </>;
  return href
    ? <Link className="metric-card" href={href}>{content}</Link>
    : <div className="metric-card">{content}</div>;
}

/** Horizontal bars scaled to the largest value in the list. */
export function BarList({ items, labels, unit, empty = "Belum ada data pada periode ini." }: {
  items: CountItem[];
  labels?: Record<string, string>;
  unit?: string;
  empty?: string;
}) {
  if (!items.length) return <p className="text-sm text-[var(--foreground-muted)]">{empty}</p>;
  const max = Math.max(...items.map((item) => item.value), 1);
  return <ul className="grid gap-3">
    {items.map((item) => <li key={item.label}>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate">{labels?.[item.label] ?? item.label}</span>
        <span className="font-semibold tabular-nums">{item.value.toLocaleString("id-ID")}{unit ? ` ${unit}` : ""}</span>
      </div>
      <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--surface-muted)]">
        <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: item.value ? `${Math.max(2, (item.value / max) * 100)}%` : 0 }} />
      </div>
    </li>)}
  </ul>;
}

/** Two daily series as paired columns. The figure has a text summary; the columns are decorative. */
export function DailyColumns({ points, firstLabel, secondLabel }: { points: DailyPoint[]; firstLabel: string; secondLabel: string }) {
  const max = Math.max(...points.flatMap((point) => [point.first, point.second]), 1);
  const firstTotal = points.reduce((total, point) => total + point.first, 0);
  const secondTotal = points.reduce((total, point) => total + point.second, 0);
  const summary = `${firstLabel} ${firstTotal}, ${secondLabel.toLowerCase()} ${secondTotal}, dari ${formatDay(points[0]?.day ?? "")} sampai ${formatDay(points.at(-1)?.day ?? "")}.`;
  return <figure className="grid gap-3">
    <div className="flex flex-wrap gap-4 text-xs text-[var(--foreground-muted)]">
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm bg-[var(--accent)]" />{firstLabel}</span>
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm bg-[#94a3b8]" />{secondLabel}</span>
    </div>
    <div aria-hidden className="flex h-36 items-end gap-px border-b border-[var(--border)]">
      {points.map((point) => <div className="flex h-full min-w-0 flex-1 items-end justify-center gap-px" key={point.day} title={`${formatDay(point.day)}: ${firstLabel.toLowerCase()} ${point.first}, ${secondLabel.toLowerCase()} ${point.second}`}>
        <div className="w-full max-w-2.5 rounded-t-sm bg-[var(--accent)]" style={{ height: `${(point.first / max) * 100}%` }} />
        <div className="w-full max-w-2.5 rounded-t-sm bg-[#94a3b8]" style={{ height: `${(point.second / max) * 100}%` }} />
      </div>)}
    </div>
    <div aria-hidden className="flex justify-between text-xs text-[var(--foreground-muted)]">
      <span>{formatDay(points[0]?.day ?? "")}</span>
      <span>{formatDay(points.at(-1)?.day ?? "")}</span>
    </div>
    <figcaption className="sr-only">{summary}</figcaption>
  </figure>;
}
