export const analyticsPeriods = [7, 30, 90] as const;
export type AnalyticsPeriod = (typeof analyticsPeriods)[number];

/** The period from `?period=`; anything unexpected falls back to 30 days. */
export function periodFromParam(value: string | undefined): AnalyticsPeriod {
  const days = Number(value);
  return (analyticsPeriods as readonly number[]).includes(days) ? days as AnalyticsPeriod : 30;
}

export type CountItem = { label: string; value: number };
export type DailyPoint = { day: string; first: number; second: number };

/** "45 menit", "6 jam", "2,5 hari": hours as a short Indonesian duration. */
export function formatDurationHours(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-";
  if (value < 1) return `${Math.max(1, Math.round(value * 60))} menit`;
  if (value < 48) return `${Math.round(value).toLocaleString("id-ID")} jam`;
  return `${(Math.round((value / 24) * 10) / 10).toLocaleString("id-ID")} hari`;
}

export function formatPercent(rate: number | null): string {
  return rate === null || !Number.isFinite(rate) ? "-" : `${Math.round(rate * 100)}%`;
}
