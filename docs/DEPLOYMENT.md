# Runbook deployment demo: Vercel + Supabase Free

Untuk langkah dari pembuatan akun sampai login pertama, mulai dari [panduan deploy dari awal](DEPLOY_VERCEL_SUPABASE.md). Runbook ini memuat detail operasional dan pemeriksaan tambahan.

Periksa kembali pricing dan limit sebelum deployment karena kebijakan penyedia dapat berubah.

## 1. Kelayakan free tier

Arsitektur tidak memerlukan layanan berbayar untuk demo kecil:

- Vercel dapat membangun Next.js langsung dari repository. Hobby ditujukan untuk penggunaan personal/nonkomersial; deployment resmi institusi perlu mengecek kelayakan plan dan kebijakan penggunaan terbaru di [Vercel Hobby plan](https://vercel.com/docs/plans/hobby).
- Vercel Cron tersedia pada Hobby tanpa biaya tambahan, tetapi setiap job hanya dapat berjalan sekali sehari dan invocation dapat bergeser sampai 59 menit dalam jam yang dipilih. Rujuk [usage and pricing Cron](https://vercel.com/docs/cron-jobs/usage-and-pricing) dan [pengelolaan Cron](https://vercel.com/docs/cron-jobs/manage-cron-jobs).
- Supabase Free menyediakan Auth, PostgreSQL, dan private Storage, tetapi project tidak aktif dapat dijeda dan backup harian terkelola tidak termasuk Free. Rujuk [Supabase billing](https://supabase.com/docs/guides/platform/billing-on-supabase), [pricing](https://supabase.com/pricing), dan [database backups](https://supabase.com/docs/guides/platform/backups).
- Email bawaan Supabase bukan jalur produksi umum. OTP pemulihan kata sandi membutuhkan custom SMTP, dan notifikasi email aplikasi memakai SMTP yang sama atau akun lain. Brevo Free menyediakan 300 email per hari dan Resend Free menyediakan 100 email per hari; kuota itu dipakai bersama oleh OTP dan notifikasi bila satu akun dipakai untuk keduanya. Periksa kembali limit sebelum peluncuran. Rujuk [SMTP Supabase](https://supabase.com/docs/guides/auth/auth-smtp), [Brevo Free](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan), dan [Resend pricing](https://resend.com/pricing).

Rp0 berarti tidak ada biaya wajib pada skala demo, bukan jaminan layanan selalu aktif, backup otomatis, atau penggunaan tanpa batas.

## 2. Buat project Supabase

Jalankan langkah berikut pada akun dan project tujuan yang sudah dipilih:

1. Buat project Supabase Free di organisasi yang sesuai.
2. Catat Project URL, publishable key, dan secret key. Secret key hanya untuk server.
3. Ambil dua connection string:
   - `DATABASE_MIGRATION_URL`: direct/session connection untuk migration dari komputer tepercaya.
   - `DATABASE_URL`: transaction pooler untuk fungsi serverless Vercel. Kode telah memakai `prepare: false` dan pool kecil.
4. Login dan tautkan CLI, kemudian dorong migration:

```powershell
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

5. Jalankan `npm.cmd run deploy:prepare`, isi `.env.vercel.local` dengan konfigurasi cloud dan `.env.bootstrap.local` dengan koneksi session/direct serta kredensial admin, lalu jalankan satu kali:

```powershell
npm.cmd run bootstrap:admin:production
```

6. `db push` biasa tidak menjalankan `supabase/seed.sql`. Untuk demo dengan data referensi fiktif, gunakan `npx.cmd supabase db push --include-seed` saat setup awal. Untuk data operasional, isi master data melalui halaman Admin.
7. Hapus `BOOTSTRAP_ADMIN_PASSWORD` dari `.env.bootstrap.local` setelah bootstrap bila tidak akan dipakai lagi. Rotasi secret jika pernah terekspos. File bootstrap tidak perlu diunggah ke Vercel.

## 3. Konfigurasi Auth

- Aktifkan public sign-up dan nonaktifkan email confirmation. Alur aplikasi langsung memprovisikan signup publik sebagai `REPORTER`; role lain tetap dibuat admin.
- Set Site URL ke domain produksi, misalnya `https://sipeka-demo.vercel.app`.
- Tambahkan domain preview hanya bila benar-benar diperlukan. Preview yang memakai database produksi dapat mengubah data nyata; gunakan project terpisah untuk pengujian yang aman.
- Buka Authentication > Email Templates > Reset password. Gunakan subjek `Kode pemulihan SIPEKA Campus` dan salin isi `supabase/templates/recovery.html` agar email menampilkan `{{ .Token }}`.
- Set masa berlaku OTP menjadi 600 detik. OTP hanya digunakan pada lupa kata sandi, bukan pada registrasi.
- Konfigurasikan Custom SMTP dari provider free tier di dashboard Supabase. Password SMTP untuk OTP disimpan di Supabase karena Supabase Auth yang mengirim email itu; jangan menaruhnya di repository. Notifikasi email aplikasi dikirim oleh server Vercel dan memakai variable `SMTP_*` tersendiri (lihat bagian 4).
- Naikkan rate limit email Supabase hanya sampai batas provider SMTP. Aplikasi juga menerapkan rate limit per jaringan dan per email.
- Untuk pilot kecil tanpa domain, Gmail SMTP dengan App Password dapat dipakai sementara. Untuk produksi publik, gunakan provider transactional email dan aktifkan SPF, DKIM, serta DMARC pada domain pengirim.

## 4. Import ke Vercel

1. Push repository ke Git provider milik pengguna.
2. Import project ke Vercel dan pilih framework Next.js. Tidak ada override build yang dibutuhkan.
3. Pilih Node.js 24.
4. Tambahkan environment variables berikut untuk Production (dan Preview hanya jika memakai backend preview terpisah):

| Variable | Lingkup | Catatan |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser + server | Project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser + server | Aman untuk browser; tetap bergantung pada policy. |
| `SUPABASE_SECRET_KEY` | Server only | Jangan pernah memakai prefix `NEXT_PUBLIC_`. |
| `DATABASE_URL` | Server only | Transaction pooler; TLS aktif. |
| `APP_ORIGIN` | Server only | Origin persis, tanpa trailing slash. |
| `IDEMPOTENCY_HASH_SECRET` | Server only | Acak dan berbeda dari secret lain. |
| `RATE_LIMIT_HASH_SECRET` | Server only | Acak dan berbeda dari secret lain. |
| `CRON_SECRET` | Server only | Acak minimal 32 karakter; Vercel mengirimkannya sebagai Bearer token ke job terjadwal. |
| `DB_POOL_MAX` | Server only | `3` untuk awal free tier. |
| `VAPID_PUBLIC_KEY` | Server only | Public key Web Push; buat dengan `npm run push:keys`. |
| `VAPID_PRIVATE_KEY` | Server only | Private key Web Push; jangan pernah diekspos ke browser/repository. |
| `VAPID_SUBJECT` | Server only | Kontak pengelola, misalnya `mailto:admin@example.org`. |
| `SMTP_HOST` | Server only | Host SMTP provider. Kosong berarti notifikasi email nonaktif. |
| `SMTP_PORT` | Server only | `587` (STARTTLS wajib) atau `465` (TLS langsung). Default `587`. |
| `SMTP_SECURE` | Server only | Opsional; `true` untuk TLS langsung. Default mengikuti port. |
| `SMTP_USER` | Server only | Username SMTP; diisi bersama `SMTP_PASSWORD`. |
| `SMTP_PASSWORD` | Server only | Password atau API key SMTP; jangan pernah diekspos ke browser/repository. |
| `SMTP_FROM` | Server only | Pengirim, misalnya `SIPEKA Campus <no-reply@kampus.ac.id>`, pada domain yang diverifikasi provider. |

`DATABASE_MIGRATION_URL`, bootstrap credentials, dan migration secret tidak perlu disimpan di Vercel runtime.

File `vercel.json` mendaftarkan `GET /api/v1/jobs/loan-reminders` pada `0 0 * * *` (sekali sehari pukul 00.00 UTC, sekitar 07.00-07.59 WIB pada presisi Hobby). Job memilih hanya pinjaman `ON_LOAN`, membuat satu notifikasi `DUE_SOON` dalam jendela 48 jam kepada peminjam, dan satu notifikasi `OVERDUE` kepada peminjam serta setiap Admin aktif. Jendela 48 jam mencegah reminder mendekati batas terlewat akibat interval harian dan pergeseran waktu eksekusi. Kunci event unik membuat invocation ulang aman dan tidak menggandakan pesan.

Setiap eksekusi terotorisasi mencatat status, durasi, dan counter aman ke activity log append-only. Administrator dapat memeriksa eksekusi terakhir, riwayat lima job, serta jumlah outbox push dari halaman **Peminjaman**. Panel ditandai perlu diperiksa bila eksekusi terakhir gagal, dispatch push ditunda, atau belum ada job berhasil dalam 26 jam. Migration `202610070014_push_delivery_admin_monitoring.sql` memberi akses ringkasan delivery hanya kepada role `ADMIN`; endpoint dan kunci subscription tidak ditampilkan.

Pada target Hobby, peringatan overdue diproses pada eksekusi harian berikutnya, bukan tepat pada detik `due_at`. Bila pilot membutuhkan interval yang lebih rapat, endpoint yang sama aman dipanggil oleh scheduler eksternal tepercaya (misalnya [Supabase Cron](https://supabase.com/docs/guides/cron)) menggunakan Bearer secret yang sama; jangan menyimpan secret tersebut di migration atau repository.

Job tetap membuat inbox ketika VAPID belum tersedia. Agar pemberitahuan muncul di luar aplikasi, konfigurasi tiga variable VAPID dan minta pengguna mengaktifkan push pada perangkatnya. Kegagalan pengiriman push tidak membatalkan inbox; delivery yang transient tetap berada dalam antrean retry.

Notifikasi email bekerja dengan pola yang sama. Setiap notifikasi untuk pengguna yang memilih **Aktifkan email** dimasukkan ke outbox `app.email_deliveries` dalam transaksi yang sama, lalu dikirim melalui SMTP setelah respons request selesai dan pada kedua job harian. Email hanya berisi judul notifikasi dan tautan ke aplikasi; isi notifikasi, seperti judul laporan atau alasan, tidak keluar dari aplikasi. Kegagalan sementara dicoba ulang setelah 2, 4, 8, dan 16 menit. Penolakan permanen dari server tujuan (kode 5xx) langsung ditandai gagal. Server yang tidak terjangkau atau login SMTP yang ditolak tidak menggagalkan pesan, tetapi menunda sisa antrean. Pesan yang belum terkirim dalam 48 jam dilewati karena inbox tetap menyimpannya. Setelah variable `SMTP_*` diisi, redeploy agar nilainya terbaca; panel **Otomasi pengingat** di halaman Peminjaman menampilkan isi outbox email dan menyebut nama variable SMTP yang tidak valid, tanpa nilainya.

Job kedua, `GET /api/v1/jobs/housekeeping`, berjalan pada `0 17 * * *` (sekitar 00.00 WIB) dengan Bearer secret yang sama. Job ini:

- mengakhiri booking `PENDING_APPROVAL` yang waktu mulainya lewat menjadi `EXPIRED`, menandai booking `APPROVED` tanpa check-in sebagai `NO_SHOW` setelah jendela check-in tutup, dan menyelesaikan booking `CHECKED_IN` yang waktunya sudah berakhir;
- mengakhiri permintaan peminjaman `PENDING_APPROVAL` atau `APPROVED` yang batas pengembaliannya lewat menjadi `EXPIRED`, lalu melepas aset `RESERVED` menjadi `AVAILABLE`;
- mengakhiri unggahan lampiran yang tidak pernah selesai atau tidak pernah dilampirkan dalam 24 jam, lalu menghapus objeknya dari Storage sehingga kuota kembali;
- menghapus idempotency key dan bucket rate limit yang kedaluwarsa, notifikasi yang sudah dibaca lebih dari 180 hari, delivery push selesai lebih dari 30 hari, serta subscription push yang dicabut atau kedaluwarsa lebih dari 30 hari.

Setiap perubahan otomatis tercatat di riwayat dan audit dengan pelaku "Sistem". Pemohon menerima notifikasi untuk permintaan yang kedaluwarsa atau ditandai tidak hadir, dan Admin diberi tahu saat aset dilepas. Hanya job yang dapat memberi status `EXPIRED`; trigger database menolak status itu dari pengguna. Eksekusi terakhir tampil di ringkasan Admin.

5. Deploy. Setelah berhasil, periksa `/api/v1/health`, login, satu alur laporan penuh, akses role yang dilarang, signed URL lampiran, aktivasi push pada HTTPS, satu pengiriman push end-to-end, serta satu eksekusi job reminder dan job housekeeping dari halaman Cron Jobs atau request Bearer terkontrol.

## 5. Preflight sebelum membagikan URL

- `npm ci && npm run verify` lulus pada commit yang dideploy.
- Migration cloud sama dengan repository; tidak ada perubahan manual yang tidak tercatat.
- Registrasi publik hanya menghasilkan role `REPORTER`; metadata klien tidak dapat memilih role lain.
- Registrasi Pelapor langsung menghasilkan sesi tanpa mengirim OTP.
- OTP pemulihan kata sandi diterima, kedaluwarsa dalam 10 menit, hanya dapat digunakan sekali, dan kata sandi baru dapat dipakai untuk login.
- Admin awal sudah mengganti password.
- Bucket `ticket-attachments` dan `profile-avatars` tetap private.
- Penggantian nama, kata sandi, pemasangan foto profil maksimal 1 MB, dan penghapusan foto berhasil untuk satu akun uji.
- Reporter A tidak dapat membaca ticket/foto Reporter B.
- Pinjaman uji dalam 48 jam menghasilkan satu reminder untuk peminjam; pinjaman lewat waktu menghasilkan satu reminder untuk peminjam dan Admin; eksekusi job kedua tidak menambah duplikat.
- Request tanpa `Authorization: Bearer <CRON_SECRET>` ke endpoint job ditolak.
- Header `Content-Security-Policy` setiap halaman memuat `script-src 'self' 'nonce-…' 'strict-dynamic'` tanpa `'unsafe-inline'`. Nonce berganti di setiap muat ulang, dan console browser tidak menampilkan pelanggaran CSP. Kebijakan ini dibuat per request di `src/proxy.ts`; semua halaman dirender per request agar script-nya membawa nonce tersebut.
- Panel otomasi di halaman Peminjaman Admin mencatat eksekusi sukses, tidak menampilkan data penerima, dan berubah menjadi perlu diperiksa ketika riwayat job kedaluwarsa atau gagal.
- Admin tidak dapat triage atau memverifikasi.
- Backup logical database serta manifest object Storage berhasil dibuat dan diuji restore di lingkungan terpisah.
- Data demo tidak memakai nama, email, nomor telepon, foto, atau lokasi orang/institusi nyata tanpa izin.

## 6. Backup free tier

Jalankan logical dump berkala dari mesin tepercaya menggunakan connection string direct. Backup database tidak mencakup byte Storage; ekspor object dan manifest metadata bucket `ticket-attachments` serta `profile-avatars` secara terpisah. Enkripsi hasil backup, batasi akses, dan uji restore. Jangan menaruh dump atau object privat di repository Git.

## 7. Alternatif hosting

Next.js dapat dipindahkan ke host Node.js lain, tetapi kesetaraan fitur App Router, proxy, timeout, dan environment harus diuji. Supabase dapat tetap menjadi backend. Cloudflare memerlukan adapter/runtime review terpisah; jangan menganggap deployment Next.js Vercel dapat dipindah tanpa perubahan.
