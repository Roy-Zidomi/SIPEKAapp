import { Alarm } from "@phosphor-icons/react/dist/ssr";

import type { LoanReminderMonitoring } from "@/modules/loans/reminder-monitoring";
import { formatDateTime } from "@/lib/format/datetime";

const healthPresentation = {
  HEALTHY: { label: "Sehat", className: "badge-success" },
  DEGRADED: { label: "Perlu diperiksa", className: "badge-danger" },
  WAITING: { label: "Menunggu eksekusi", className: "badge-warning" },
} as const;

function formatDuration(milliseconds: number) {
  if (milliseconds < 1_000) return `${milliseconds} ms`;
  return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(milliseconds / 1_000)} detik`;
}

export function LoanReminderMonitor({ data }: { data: LoanReminderMonitoring }) {
  const lastRun = data.recentRuns[0] ?? null;
  const health = healthPresentation[data.health];
  const warning = data.health === "WAITING"
    ? "Belum ada riwayat eksekusi. Panel ini terisi setelah Vercel Cron berjalan untuk pertama kali."
    : lastRun?.status === "FAILED"
      ? `Eksekusi terakhir gagal dengan kode ${lastRun.errorCode ?? "INTERNAL_ERROR"}. Periksa log fungsi Vercel.`
      : lastRun?.push?.deferred
        ? "Notifikasi di aplikasi berhasil diproses, tetapi pengiriman Web Push ditunda. Eksekusi berikutnya akan mencoba mengirim ulang."
        : lastRun?.email?.deferred
          ? "Notifikasi di aplikasi berhasil diproses, tetapi pengiriman email ditunda. Eksekusi berikutnya akan mencoba mengirim ulang."
          : data.stale
            ? `Belum ada eksekusi berhasil dalam ${data.healthyWithinHours} jam. Periksa Vercel Cron dan CRON_SECRET.`
            : null;

  return (
    <section className="panel mt-6 overflow-hidden" aria-labelledby="loan-reminder-monitor-title">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] p-5">
        <div>
          <h2 className="card-title text-xl" id="loan-reminder-monitor-title"><Alarm aria-hidden="true" className="card-title-icon" size={20} />Otomasi pengingat</h2>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            Ringkasan aman tanpa nama peminjam, tujuan, alamat email, endpoint, atau kunci perangkat.
          </p>
        </div>
        <span className={`badge ${health.className}`}>{health.label}</span>
      </div>

      {warning ? <p className="alert alert-warning m-5" role="status">{warning}</p> : null}

      <dl className="grid gap-px bg-[var(--border)] sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-[var(--surface)] p-4">
          <dt className="metric-label">Eksekusi terakhir</dt>
          <dd className="mt-2 font-semibold">{lastRun ? formatDateTime(lastRun.completedAt) : "Belum tersedia"}</dd>
        </div>
        <div className="bg-[var(--surface)] p-4">
          <dt className="metric-label">Durasi</dt>
          <dd className="mt-2 font-semibold">{lastRun ? formatDuration(lastRun.durationMs) : "Belum tersedia"}</dd>
        </div>
        <div className="bg-[var(--surface)] p-4">
          <dt className="metric-label">Notifikasi dibuat</dt>
          <dd className="mt-2 text-xl font-semibold">{lastRun?.reminders?.notifications_created ?? 0}</dd>
        </div>
        <div className="bg-[var(--surface)] p-4">
          <dt className="metric-label">Push terkirim</dt>
          <dd className="mt-2 text-xl font-semibold">{lastRun?.push?.delivered ?? 0}</dd>
        </div>
      </dl>

      <div className="border-t border-[var(--border)] p-5">
        <h3 className="font-semibold">Antrean pengiriman Web Push</h3>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-sm text-[var(--foreground-muted)]">Menunggu</dt><dd className="mt-1 text-lg font-semibold">{data.deliveries.pending}</dd></div>
          <div><dt className="text-sm text-[var(--foreground-muted)]">Sedang diproses</dt><dd className="mt-1 text-lg font-semibold">{data.deliveries.processing}</dd></div>
          <div><dt className="text-sm text-[var(--foreground-muted)]">Gagal permanen</dt><dd className="mt-1 text-lg font-semibold">{data.deliveries.failed}</dd></div>
          <div><dt className="text-sm text-[var(--foreground-muted)]">Terkirim 24 jam</dt><dd className="mt-1 text-lg font-semibold">{data.deliveries.deliveredLast24Hours}</dd></div>
        </dl>
        {lastRun?.push && !lastRun.push.configured ? (
          <p className="mt-4 text-sm text-[var(--foreground-muted)]">
            Web Push belum dikonfigurasi. Notifikasi di aplikasi tetap aktif dan menjadi sumber utama.
          </p>
        ) : null}
      </div>

      <div className="border-t border-[var(--border)] p-5">
        <h3 className="font-semibold">Antrean pengiriman email</h3>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-sm text-[var(--foreground-muted)]">Menunggu</dt><dd className="mt-1 text-lg font-semibold">{data.email.pending}</dd></div>
          <div><dt className="text-sm text-[var(--foreground-muted)]">Sedang diproses</dt><dd className="mt-1 text-lg font-semibold">{data.email.processing}</dd></div>
          <div><dt className="text-sm text-[var(--foreground-muted)]">Gagal permanen</dt><dd className="mt-1 text-lg font-semibold">{data.email.failed}</dd></div>
          <div><dt className="text-sm text-[var(--foreground-muted)]">Terkirim 24 jam</dt><dd className="mt-1 text-lg font-semibold">{data.email.sentLast24Hours}</dd></div>
        </dl>
        {data.email.state === "OFF" ? (
          <p className="mt-4 text-sm text-[var(--foreground-muted)]">
            Email belum dikonfigurasi. Isi variabel <code>SMTP_*</code> di Vercel agar pengguna dapat mengaktifkan notifikasi email.
          </p>
        ) : null}
        {data.email.state === "INVALID" ? (
          <p className="alert alert-warning mt-4" role="status">
            Konfigurasi SMTP tidak valid, sehingga email nonaktif. Periksa {data.email.invalidVariables.join(", ")} di Vercel.
          </p>
        ) : null}
      </div>

      {data.recentRuns.length ? (
        <div className="border-t border-[var(--border)]">
          <div className="p-5 pb-3"><h3 className="font-semibold">Riwayat terbaru</h3></div>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Waktu</th><th>Status</th><th>Kandidat</th><th>Notifikasi</th><th>Push</th><th>Email</th></tr></thead>
              <tbody>
                {data.recentRuns.slice(0, 5).map((run) => (
                  <tr key={run.requestId}>
                    <td>{formatDateTime(run.completedAt)}</td>
                    <td>
                      <span className={`badge ${run.status === "SUCCEEDED" ? "badge-success" : "badge-danger"}`}>
                        {run.status === "SUCCEEDED" ? "Berhasil" : "Gagal"}
                      </span>
                      {run.errorCode ? <span className="mt-1 block">{run.errorCode}</span> : null}
                    </td>
                    <td>{run.reminders?.candidates ?? 0}</td>
                    <td>{run.reminders?.notifications_created ?? 0}</td>
                    <td>{run.push ? `${run.push.delivered}/${run.push.processed}` : "0/0"}</td>
                    <td>{run.email?.configured ? `${run.email.sent}/${run.email.processed}` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
