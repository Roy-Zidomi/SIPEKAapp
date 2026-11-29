# Deploy SIPEKA ke Vercel + Supabase dari awal

Panduan ini memakai repository `https://github.com/Roy-Zidomi/SIPEKAapp`. Vercel menjalankan aplikasi Next.js; Supabase menyediakan Auth, PostgreSQL, dan Storage. Deployment cloud tidak memerlukan Docker di laptop.

Contoh perintah memakai PowerShell di folder project. Gunakan `npm.cmd` dan `npx.cmd` jika Windows memblokir `npm.ps1` atau `npx.ps1`.

## 1. Buat akun dan project Supabase

1. Daftar/login di [Supabase Dashboard](https://supabase.com/dashboard), misalnya melalui akun GitHub.
2. Buat organisasi lalu pilih **New project**. Pilih Free untuk percobaan, nama misalnya `sipeka-app`, dan region terdekat yang tersedia dengan pengguna/Vercel.
3. Buat database password yang kuat dan simpan di password manager. Password ini berbeda dari password login admin aplikasi dan secret API key.
4. Tunggu project siap, lalu catat **Project ref** dari URL dashboard atau pengaturan project.
5. Dari **Connect** dan pengaturan **API Keys**, ambil Project URL, publishable key, dan secret key. Pakai key `sb_publishable_...` untuk browser dan `sb_secret_...` untuk server. Lihat [panduan API keys](https://supabase.com/docs/guides/getting-started/api-keys).

## 2. Siapkan environment cloud di laptop

Jalankan sekali:

```powershell
npm.cmd run deploy:prepare
```

Perintah ini membuat dua file yang diabaikan Git, dengan empat secret aplikasi acak yang berbeda. Jika file sudah ada, perintah menolak menimpanya; lanjutkan mengisi file tersebut. `.env.local` development tetap tersedia.

Isi `.env.vercel.local` berdasarkan tabel berikut:

| Variable | Nilai yang diisi |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL, misalnya `https://<project-ref>.supabase.co`. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key dari Supabase. |
| `SUPABASE_SECRET_KEY` | Secret key Supabase, hanya untuk server. |
| `DATABASE_URL` | Dari **Connect > Transaction pooler**, port **6543**. |
| `DB_POOL_MAX` | Tetap `3` untuk awal. |
| `APP_ORIGIN` | Domain produksi Vercel yang sebenarnya, misalnya `https://sipeka-app.vercel.app`, tanpa slash akhir. Sesuaikan setelah Vercel menetapkan domain. |
| `CSRF_SECRET`, `IDEMPOTENCY_HASH_SECRET`, `RATE_LIMIT_HASH_SECRET`, `CRON_SECRET` | Sudah dibuat otomatis; simpan nilainya. |
| Tiga variable `VAPID_*` | Boleh kosong untuk deployment pertama; inbox notifikasi tetap bekerja. |
| Variable `SMTP_*` | Boleh kosong; selama `SMTP_HOST` kosong, notifikasi email nonaktif dan inbox tetap bekerja. |

Isi `.env.bootstrap.local`:

| Variable | Nilai yang diisi |
| --- | --- |
| `DATABASE_MIGRATION_URL` | Dari **Connect > Session pooler**, port **5432**, cocok untuk laptop dengan IPv4. Direct connection juga dapat digunakan bila jaringan mendukung IPv6. |
| `BOOTSTRAP_ADMIN_EMAIL` | Alamat email admin Anda. |
| `BOOTSTRAP_ADMIN_PASSWORD` | Password admin unik, minimal **12 karakter**. |

Salin connection string dari dashboard. Host pooler berbeda antarproject; jangan menebaknya dari region. Ganti placeholder password dengan database password dan URL-encode karakter khusus seperti `@`, `#`, `/`, `?`, `$`, atau `%`. Contoh `@` menjadi `%40`. Simpan nilai `KEY=value` tanpa spasi tambahan. Detail mode koneksi ada di [dokumentasi koneksi Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres).

**Hanya `.env.vercel.local` yang disalin ke Vercel.** `.env.bootstrap.local` menyimpan kredensial setup admin dan tetap di laptop. Jangan mengunggah file environment berisi kredensial ke GitHub atau mengirim isinya ke chat.

## 3. Terapkan database Supabase

Jalankan berurutan, mengganti `YOUR_PROJECT_REF` dengan project ref sebenarnya:

```powershell
npx.cmd supabase login
npx.cmd supabase link --project-ref YOUR_PROJECT_REF
npx.cmd supabase db push --dry-run
npx.cmd supabase db push
```

Login meminta otorisasi akun; saat link meminta database password, masukkan password database dari langkah 1. `--dry-run` menampilkan migrasi yang akan diterapkan. `db push` menerapkan seluruh migrasi baru secara berurutan, termasuk schema `app`, role database, RLS, dan bucket Storage. Jangan menyalin hanya migrasi pertama ke SQL Editor.

Untuk percobaan dengan gedung, ruangan, dan aset contoh, jalankan saat setup awal:

```powershell
npx.cmd supabase db push --include-seed
```

Seed berisi data referensi fiktif. Untuk layanan operasional, isi master data melalui halaman Admin sesuai kondisi kampus. Perintah `db push` biasa tidak menjalankan seed. Hindari `db reset` untuk setup cloud: gunakan migrasi agar data tetap tersimpan. Opsi CLI dijelaskan pada [referensi db push](https://supabase.com/docs/reference/cli/supabase-db-push).

Konfirmasi di Supabase bahwa bucket `ticket-attachments` dan `profile-avatars` ada dan bersifat **private**. Tabel aplikasi berada pada schema **app**, jadi pilih schema tersebut pada Table Editor; tidak perlu mengekspos schema `app` melalui Data API.

## 4. Atur Auth dan buat admin

Konfigurasi `supabase/config.toml` berlaku untuk layanan lokal; `db push` tidak otomatis menyalin pengaturan Auth/email ini ke dashboard cloud.

Di pengaturan **Authentication** Supabase:

1. Aktifkan email/password login dan izinkan signup pengguna baru.
2. Nonaktifkan **Confirm email**. Alur signup project ini langsung membuat sesi dan memberikan role `REPORTER`.
3. Set minimum password length ke **12** dan masa berlaku email OTP ke **600 detik**.
4. Pada **URL Configuration**, set **Site URL** ke domain produksi Vercel. Sesuaikan setelah domain sebenarnya tersedia.
5. Untuk lupa password, buka **Email Templates > Reset password**, gunakan subjek `Kode pemulihan SIPEKA Campus`, lalu salin isi `supabase/templates/recovery.html`. Aplikasi meminta kode OTP, sehingga email harus menampilkan `{{ .Token }}`.

Pengiriman OTP ke email pengguna umum memerlukan **custom SMTP** di Supabase. Email bawaan terbatas pada alamat yang diizinkan untuk project dan memiliki rate limit rendah; lihat [SMTP Supabase](https://supabase.com/docs/guides/auth/auth-smtp). Anda dapat menguji login dan registrasi terlebih dahulu, lalu menyiapkan SMTP sebelum membagikan fitur lupa password. Kredensial SMTP diisi di Supabase karena Supabase Auth yang mengirim email.

Setelah migrasi selesai dan kedua file environment terisi, buat admin:

```powershell
npm.cmd run bootstrap:admin:production
```

Perintah membaca dua file cloud secara eksplisit, memakai TLS untuk koneksi database cloud, serta membuat profil `ADMIN` dan pengaturan layanan. Password tidak dicetak. Menjalankan ulang bootstrap untuk email yang sama juga mengganti password akun tersebut menjadi nilai bootstrap saat itu.

## 5. Import repository ke Vercel

1. Daftar/login di [Vercel](https://vercel.com/signup), misalnya melalui GitHub.
2. Pastikan perubahan project yang ingin dideploy sudah tersimpan pada repository GitHub. Periksa `git status` dan commit/push file yang memang ingin disertakan; file `*.local` tetap diabaikan Git.
3. Pilih **Add New > Project**, hubungkan GitHub, lalu import repository **Roy-Zidomi/SIPEKAapp**.
4. Pilih nama project, misalnya `sipeka-app`. Gunakan **Framework Preset: Next.js** dan **Root Directory: `./`**.
5. Gunakan **Node.js 24.x**, install command `npm ci`, build command `npm run build`, dan output directory default Next.js. Node 24 tersedia di Vercel; lihat [versi Node yang didukung](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions).
6. Tambahkan variable dari `.env.vercel.local`. Pada pengaturan environment, pilih **Production**; Preview memerlukan backend dan `APP_ORIGIN` tersendiri bila nanti digunakan. Masukkan nilai tanpa tanda kutip pembungkus. Jangan menambahkan variable bootstrap atau `DATABASE_MIGRATION_URL`.
7. Klik **Deploy** dan tunggu build selesai.
8. Lihat domain produksi di **Settings > Domains**. Bila domain berbeda dari contoh, ubah `APP_ORIGIN` di Vercel dan file cloud lokal, sesuaikan Site URL Supabase, lalu **Redeploy**.

Perubahan environment Vercel berlaku untuk deployment berikutnya. Perubahan variable `NEXT_PUBLIC_*` memerlukan build ulang karena nilainya masuk ke bundle browser; lihat [environment variables Vercel](https://vercel.com/docs/environment-variables).

Konfigurasi cron sudah ada di `vercel.json`. `CRON_SECRET` harus terisi untuk kedua job. Pada Hobby, tiap job harian berjalan dalam jam yang dijadwalkan: reminder sekitar **07.00–07.59 WIB** dan housekeeping sekitar **00.00–00.59 WIB**. Detail limit ada di [Vercel Cron](https://vercel.com/docs/cron-jobs/usage-and-pricing).

Untuk memilih plan, sesuaikan penggunaan project: Hobby ditujukan untuk penggunaan personal/nonkomersial menurut [ketentuan Hobby](https://vercel.com/docs/plans/hobby).

## 6. Uji deployment pertama

1. Buka `https://<domain-produksi>/api/v1/health`. Respons yang diharapkan: `data.status` bernilai `ok`. Endpoint ini hanya memastikan aplikasi merespons; belum membuktikan koneksi database.
2. Buka `/login` dan login dengan email/password bootstrap. Pastikan halaman Admin menampilkan data tanpa error: ini memeriksa Auth dan query database.
3. Daftarkan satu Pelapor di `/register`. Pastikan langsung masuk tanpa OTP, kemudian buat laporan dan unggah satu gambar untuk memeriksa database serta Storage.
4. Buat Koordinator dan Teknisi melalui halaman Admin, lalu uji penugasan dan penyelesaian laporan.
5. Periksa **Settings > Cron Jobs** pada Vercel dan monitoring otomasi di halaman Admin. Request tanpa Bearer secret ke endpoint job harus ditolak.
6. Jika SMTP sudah tersedia, uji kode lupa password dan login dengan password baru.

Web Push dapat ditambahkan setelah alur dasar bekerja: jalankan `npm.cmd run push:keys`, isi tiga variable `VAPID_*` di Vercel dengan key dan kontak pengelola yang sesuai, redeploy, lalu aktifkan notifikasi pada perangkat melalui HTTPS.

Notifikasi email dapat ditambahkan dengan cara serupa:

1. Siapkan akun SMTP pada provider transactional email (misalnya Brevo atau Resend), lalu verifikasi domain pengirim (SPF dan DKIM) sesuai petunjuk provider.
2. Isi di Vercel: `SMTP_HOST`, `SMTP_PORT` (`587`, atau `465` untuk TLS langsung), `SMTP_USER`, `SMTP_PASSWORD`, dan `SMTP_FROM`, misalnya `SIPEKA Campus <no-reply@domain-anda>`.
3. Redeploy, lalu buka **Notifikasi** dan pilih **Aktifkan email** dengan akun uji. Buat kejadian yang memberi notifikasi ke akun itu dan pastikan emailnya masuk.
4. Bila email tidak masuk, buka panel **Otomasi pengingat** di halaman Peminjaman sebagai Admin. Panel itu menunjukkan antrean email, jumlah yang gagal, dan nama variable SMTP yang tidak valid. Log fungsi Vercel memuat pesan galat SMTP.

## Kendala yang sering muncul

| Gejala | Yang diperiksa |
| --- | --- |
| Login atau aksi mendapat error origin/403 | `APP_ORIGIN` harus sama persis dengan origin di browser, memakai HTTPS dan tanpa slash akhir; redeploy setelah diubah. |
| Error connection timeout/database | Pastikan `DATABASE_URL` memakai transaction pooler **6543**, host dari dashboard, password database yang benar dan sudah URL-encoded, serta project Supabase aktif. |
| Error saat bootstrap dari laptop | Pakai session pooler **5432** bila direct host tidak dapat diakses melalui IPv4; pastikan migrasi sudah diterapkan. |
| Daftar gedung/ruangan kosong | Data referensi belum diisi; gunakan seed hanya untuk percobaan atau tambahkan master data lewat Admin. |
| Signup meminta konfirmasi atau gagal membuat sesi | Periksa **Confirm email** sudah nonaktif dan signup diizinkan pada Auth cloud. |
| Kode lupa password tidak masuk | Periksa custom SMTP, template `{{ .Token }}`, dan rate limit Auth. |
| Tombol **Aktifkan email** tidak muncul | `SMTP_HOST` kosong atau variable `SMTP_*` tidak valid; panel **Otomasi pengingat** menyebut namanya. Redeploy setelah mengubahnya. |
| Notifikasi email gagal atau menumpuk di antrean | Periksa host, port, kredensial, dan domain pengirim di provider SMTP serta log fungsi Vercel. Pesan yang belum terkirim dalam 48 jam dilewati; inbox tetap menyimpannya. |
| `npm.ps1 cannot be loaded` | Gunakan `npm.cmd` dan `npx.cmd` di PowerShell. |

Pemeriksaan backup, isolasi akses antarpengguna, dan detail operasional lanjutan tersedia di [runbook deployment](DEPLOYMENT.md).
