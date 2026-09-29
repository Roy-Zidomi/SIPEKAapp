# FixFlow Campus

MVP sistem pemeliharaan fasilitas kampus: pelapor membuat laporan, koordinator melakukan triage dan penugasan, teknisi mencatat pekerjaan, lalu koordinator memverifikasi hasil sebelum ticket ditutup.

## Yang sudah tersedia

- Empat role terpisah: `REPORTER`, `COORDINATOR`, `TECHNICIAN`, dan `ADMIN`.
- Workflow transaksi dari `SUBMITTED` sampai `CLOSED`, termasuk permintaan informasi, vendor, reassignment, `WAITING`, resolusi, pengembalian hasil, dan pembatalan.
- Optimistic concurrency melalui `expected_version`, idempotency key, row lock, histori status, dan activity log.
- Lampiran JPG/PNG/WebP privat: signed upload, pemeriksaan magic bytes, batas 2 MB/file, 3 file/aksi, 12 MB/ticket, dan signed read URL 60 detik.
- PostgreSQL private schema, least-privilege runtime role, RLS berbasis actor context, dan constraint untuk satu assignment aktif/satu resolusi pending.
- UI responsif untuk pelapor, koordinator, teknisi, dan admin.
- Teknisi internal memiliki cakupan gedung dan bidang; pilihan Koordinator otomatis difilter dan divalidasi ulang oleh database.
- Notifikasi penugasan in-app bersifat privat dan hanya dibuat untuk akun teknisi yang dipilih.
- Profil mandiri untuk semua role: foto privat, nama tampilan, kata sandi, dan informasi akun.
- Registrasi mandiri langsung khusus pelapor; OTP email hanya digunakan untuk pemulihan kata sandi dan role operasional lain tetap dikelola admin.
- Next.js App Router, Supabase Auth/Storage/PostgreSQL, Vitest, Playwright, dan CI.

Panduan untuk pengguna akhir tersedia di [docs/PANDUAN_PENGGUNA.md](docs/PANDUAN_PENGGUNA.md). Dokumen acuan dan keputusan teknis ada di [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md), [docs/decisions.md](docs/decisions.md), dan [docs/traceability.md](docs/traceability.md).

Roadmap ekspansi layanan pembelajaran—kesiapan ruang, booking/peminjaman, dan helpdesk—masih berstatus draft dan belum diimplementasikan. Lihat [PRD Campus Learning Services](docs/PRD_CAMPUS_LEARNING_SERVICES.md) serta [Implementation Plan Campus Learning Services](docs/IMPLEMENTATION_PLAN_CAMPUS_LEARNING_SERVICES.md).

## Menjalankan secara lokal

Prasyarat: Node.js 24, npm 11, dan Docker Desktop yang sedang berjalan.

```powershell
npm install
Copy-Item .env.example .env.local
npx supabase start
npm run db:reset
npm run bootstrap:admin
npm run dev
```

Setelah `npx supabase start`, salin URL serta publishable/secret key lokal ke `.env.local`. Isi secret aplikasi dengan nilai acak minimal 32 karakter. Jangan commit `.env.local`.

Registrasi pelapor tersedia di `http://localhost:3000/register` dan langsung membuat sesi tanpa OTP. Pemulihan kata sandi tersedia di `http://localhost:3000/forgot-password`; pada lingkungan lokal, email OTP recovery tidak dikirim ke internet dan dapat dibuka gratis melalui inbox Supabase di `http://127.0.0.1:54324`. Setelah mengubah `supabase/config.toml` atau template email, restart layanan Supabase agar konfigurasi diterapkan.

Saat development, `http://localhost:3000` dan `http://127.0.0.1:3000` diperlakukan sebagai alias origin lokal selama protokol dan port sama. Production tetap hanya menerima `APP_ORIGIN` yang dikonfigurasi.

Bootstrap hanya membuat/memulihkan satu profil admin dan singleton `service_settings`. Password dibaca dari `BOOTSTRAP_ADMIN_PASSWORD` dan tidak dicetak oleh skrip. Data lokasi seed seluruhnya fiktif.

## Pemeriksaan kualitas

```powershell
npm run verify
npm run test:e2e
```

`npm run verify` menjalankan lint, type-check, unit test, lalu production build. Uji database dan E2E memerlukan Docker/Supabase lokal; browser Playwright dipasang sekali dengan `npx playwright install chromium`.

## Deployment demo Rp0

Target paling sederhana adalah Vercel untuk Next.js dan satu project Supabase Free untuk Auth, PostgreSQL, serta Storage. Langkah lengkap dan guardrail terdapat di [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

Repository ini hanya disiapkan agar dapat dideploy. Tidak ada project cloud, akun eksternal, database produksi, atau deployment publik yang dibuat otomatis.

## Batas MVP

SLA otomatis, dashboard analitik, deteksi duplikat, notifikasi kanal eksternal, dan integrasi institusional berada di backlog Versi 1. Vendor/personel eksternal adalah master data, bukan akun login. Administrator tidak otomatis memiliki kewenangan operasional ticket.
