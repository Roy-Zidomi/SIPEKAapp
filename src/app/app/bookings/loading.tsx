export default function BookingsLoading() {
  return <div aria-busy="true" aria-label="Memuat booking" className="grid gap-4"><div className="h-24 animate-pulse rounded-[var(--radius-panel)] bg-[var(--surface-muted)]" /><div className="h-64 animate-pulse rounded-[var(--radius-panel)] bg-[var(--surface-muted)]" /></div>;
}
