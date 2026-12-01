# SIPEKA Campus

[![CI](https://github.com/Roy-Zidomi/SIPEKAapp/actions/workflows/ci.yml/badge.svg)](https://github.com/Roy-Zidomi/SIPEKAapp/actions/workflows/ci.yml)

Pusat layanan operasional pembelajaran kampus: pelaporan fasilitas, kesiapan ruang, booking ruang/laboratorium, peminjaman alat, dan helpdesk pembelajaran/teknologi.

**Demo daring:** https://sipek-app.vercel.app (data demo fiktif)

| | |
| --- | --- |
| Peran | Pelapor, Koordinator, Teknisi, Administrator |
| Teknologi | Next.js 16 (App Router, TypeScript), Supabase (PostgreSQL 17, Auth, Storage privat), Vercel dan Vercel Cron |
| Keamanan | Row Level Security dengan role database berhak minimum, CSRF (Origin + token), CSP dengan nonce, rate limit, idempotency key, audit append-only |
| Pengujian | Unit dan contract (Vitest), integrasi database lewat role runtime, end-to-end desktop dan ponsel (Playwright), CI GitHub Actions di setiap push |
| Dokumen | [Panduan pengguna](docs/PANDUAN_PENGGUNA.md) ([PDF](docs/Panduan_Pengguna_SIPEKA_Campus.pdf), [Word](docs/Panduan_Pengguna_SIPEKA_Campus.docx)), [panduan presentasi](docs/PRESENTASI.md), [penjelasan sistem untuk presentasi (PDF)](docs/Mengenal_SIPEKA_Campus.pdf), [diagram UML, DFD, ERD, dan wireframe](docs/diagrams/README.md), [keputusan](docs/decisions.md), [laporan pengujian](docs/test-reports) |

## Yang sudah tersedia

- Empat role terpisah: `REPORTER`, `COORDINATOR`, `TECHNICIAN`, dan `ADMIN`.
- Workflow transaksi dari `SUBMITTED` sampai `CLOSED`, termasuk permintaan informasi, vendor, reassignment, `WAITING`, resolusi, pengembalian hasil, dan pembatalan.
- Optimistic concurrency melalui `expected_version`, idempotency key, row lock, histori status, dan activity log.
- Lampiran JPG/PNG/WebP privat: signed upload, pemeriksaan magic bytes, batas 2 MB/file, 3 file/aksi, 12 MB/ticket, dan signed read URL 60 detik.
- PostgreSQL private schema, least-privilege runtime role, RLS berbasis actor context, dan constraint untuk satu assignment aktif/satu resolusi pending.
- UI responsif untuk pelapor, koordinator, teknisi, dan admin.
- Teknisi internal memiliki cakupan gedung dan bidang; pilihan Koordinator otomatis difilter dan divalidasi ulang oleh database.
- Kesiapan ruang berbasis checklist; temuan kritis otomatis membuat laporan fasilitas terkait.
- QR per ruang: Administrator mencetak label, dan pemindaian (setelah login) membuka status ruang, fasilitas, laporan aktif, jadwal booking, serta tombol lapor dengan lokasi terisi.
- Booking ruang/laboratorium dengan pemeriksaan ketersediaan, persetujuan Admin, anti-double-booking, check-in, dan penyelesaian.
- Peminjaman alat per aset serial dengan persetujuan, checkout, kondisi pengembalian, dan laporan otomatis untuk alat rusak.
- Pengingat batas pengembalian otomatis: peminjam diberi tahu dalam 48 jam sebelum jatuh tempo; pinjaman terlambat diberitahukan kepada peminjam dan Administrator. Daftar dan dashboard Admin menyediakan badge, filter, serta kartu prioritas tenggat tanpa mengubah status workflow.
- Monitoring aman untuk job pengingat dan outbox Web Push tersedia bagi Administrator, dengan audit append-only dan tanpa mengekspos endpoint atau kunci perangkat.
- Helpdesk akun, Wi-Fi, LMS, software laboratorium, dan perangkat pembelajaran menggunakan workflow ticket yang sama.
- Inbox privat, Web Push per perangkat, dan notifikasi email bagi yang mengaktifkannya. Penugasan hanya dikirim kepada teknisi yang dipilih; event lain diarahkan kepada stakeholder terkait.
- Pengumuman gangguan dan pemeliharaan dari Koordinator atau Administrator, tampil di setiap halaman dan pada formulir laporan, helpdesk, serta halaman ruang yang terkait, agar masalah yang sudah diketahui tidak dilaporkan ulang.
- Profil mandiri untuk semua role: foto privat, nama tampilan, kata sandi, dan informasi akun.
- Tampilan terang atau gelap (mengikuti perangkat sampai dipilih) dan sidebar yang bisa diciutkan menjadi ikon saja; keduanya disimpan per perangkat dan sudah diterapkan sejak halaman pertama kali tampil.
- Ikon pada menu dan kartu, tampilan responsif yang diperiksa di lebar ponsel 390 px untuk semua peran.
- Registrasi mandiri langsung khusus pelapor, tanpa OTP. Kata sandi yang terlupa direset oleh Administrator dengan kata sandi sementara yang wajib diganti, dan role operasional lain tetap dikelola admin.
- Next.js App Router, Supabase Auth/Storage/PostgreSQL, Vitest, Playwright, dan CI.

Panduan untuk pengguna akhir tersedia di [docs/PANDUAN_PENGGUNA.md](docs/PANDUAN_PENGGUNA.md), juga sebagai [PDF](docs/Panduan_Pengguna_SIPEKA_Campus.pdf) dan [Word](docs/Panduan_Pengguna_SIPEKA_Campus.docx) dengan screenshot aplikasi. Dokumen acuan dan keputusan teknis ada di [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md), [docs/decisions.md](docs/decisions.md), dan [docs/traceability.md](docs/traceability.md).

Baseline dan rancangan implementasi layanan pembelajaran tersedia pada [PRD Campus Learning Services](docs/PRD_CAMPUS_LEARNING_SERVICES.md) serta [Implementation Plan Campus Learning Services](docs/IMPLEMENTATION_PLAN_CAMPUS_LEARNING_SERVICES.md).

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

Web Push bersifat opsional. Jalankan `npm run push:keys`, lalu salin `publicKey` dan `privateKey` ke `VAPID_PUBLIC_KEY` dan `VAPID_PRIVATE_KEY`; isi `VAPID_SUBJECT` dengan alamat `mailto:` pengelola. Tanpa ketiga nilai ini, inbox notifikasi tetap berfungsi tetapi tombol aktivasi push memberi tahu bahwa server belum dikonfigurasi.

Notifikasi email juga opsional dan memakai SMTP provider pilihan pengelola. Isi `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, dan `SMTP_FROM`; selama `SMTP_HOST` kosong, email nonaktif. Setiap pengguna tetap harus memilih **Aktifkan email** di halaman Notifikasi, dan email hanya memuat judul pemberitahuan serta tautannya. Untuk mencoba secara lokal tanpa internet, arahkan SMTP ke inbox Supabase lokal (Mailpit) dengan `SMTP_HOST=127.0.0.1` dan port SMTP-nya bila `[local_smtp] smtp_port` diisi di `supabase/config.toml`.

Pengingat jatuh tempo memakai job terautentikasi. Isi `CRON_SECRET` dengan nilai acak minimal 32 karakter. Pada Vercel, [vercel.json](vercel.json) menjalankan job sekali sehari sekitar pukul 07.00 WIB; inbox tetap dibuat tanpa VAPID, sedangkan pemberitahuan di luar aplikasi memerlukan Web Push aktif pada perangkat pengguna. Untuk menguji job secara lokal saat aplikasi berjalan:

```powershell
$headers = @{ Authorization = "Bearer nilai-CRON_SECRET-yang-sama" }
Invoke-RestMethod -Headers $headers http://localhost:3000/api/v1/jobs/loan-reminders
Invoke-RestMethod -Headers $headers http://localhost:3000/api/v1/jobs/housekeeping
```

Job housekeeping berjalan sekitar pukul 00.00 WIB. Job ini mengakhiri booking dan peminjaman yang terlewat, melepas aset yang tidak diambil, membersihkan lampiran terbengkalai dari Storage, dan menghapus data teknis kedaluwarsa. Rinciannya ada di [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

Registrasi pelapor tersedia di `http://localhost:3000/register` dan langsung membuat sesi tanpa OTP. Tidak ada pemulihan kata sandi lewat email: pengguna yang lupa kata sandi meminta Administrator memilih **Reset kata sandi** di halaman Administrasi. Setelah mengubah `supabase/config.toml`, restart layanan Supabase agar konfigurasi diterapkan.

Saat development, `http://localhost:3000` dan `http://127.0.0.1:3000` diperlakukan sebagai alias origin lokal selama protokol dan port sama. Production tetap hanya menerima `APP_ORIGIN` yang dikonfigurasi.

Bootstrap hanya membuat/memulihkan satu profil admin dan singleton `service_settings`. Password dibaca dari `BOOTSTRAP_ADMIN_PASSWORD` dan tidak dicetak oleh skrip. Data lokasi seed seluruhnya fiktif.

## Pemeriksaan kualitas

```powershell
npm run verify
npm run test:e2e
```

`npm run verify` menjalankan lint, type-check, unit test, lalu production build. Uji database dan E2E memerlukan Docker/Supabase lokal; browser Playwright dipasang sekali dengan `npx playwright install chromium`.

E2E memakai port 3000. Bila port itu sudah dipakai aplikasi lain, isi `PLAYWRIGHT_BASE_URL` dan `APP_ORIGIN` dengan alamat yang sama pada port lain, misalnya `http://127.0.0.1:3100`, sebelum menjalankan `npm run test:e2e`.

## Deployment demo Rp0

Target paling sederhana adalah Vercel untuk Next.js dan satu project Supabase Free untuk Auth, PostgreSQL, serta Storage. Langkah lengkap dan guardrail terdapat di [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

Untuk mulai dari pembuatan akun, ikuti [Panduan deploy Vercel + Supabase dari awal](docs/DEPLOY_VERCEL_SUPABASE.md). Jalankan `npm.cmd run deploy:prepare` untuk membuat template cloud di `.env.vercel.local`, empat secret acak, serta file bootstrap admin terpisah di `.env.bootstrap.local`. Konfigurasi development di `.env.local` tetap dapat digunakan.

Repository ini hanya disiapkan agar dapat dideploy. Tidak ada project cloud, akun eksternal, database produksi, atau deployment publik yang dibuat otomatis.

## Batas MVP

SLA otomatis, deteksi duplikat, recurrence booking, kalender akademik, SSO/SIAKAD/LMS, SMS/WhatsApp, dan analitik historis lanjutan belum termasuk; notifikasi email tersedia bila SMTP dikonfigurasi dan pengguna mengaktifkannya. Vendor/personel eksternal adalah master data, bukan akun login. Administrator tidak otomatis memiliki kewenangan operasional ticket.
