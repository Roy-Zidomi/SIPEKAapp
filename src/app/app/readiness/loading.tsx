export default function ReadinessLoading() {
  return <div aria-busy="true" aria-label="Memuat kesiapan ruang" className="grid gap-4">
    <div className="h-24 animate-pulse rounded-[var(--radius-panel)] bg-[var(--surface-muted)]" />
    <div className="h-52 animate-pulse rounded-[var(--radius-panel)] bg-[var(--surface-muted)]" />
  </div>;
}
