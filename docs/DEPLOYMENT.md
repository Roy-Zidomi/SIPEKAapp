# Runbook deployment demo: Vercel + Supabase Free

Terakhir diverifikasi: 22 September 2026. Periksa kembali pricing dan limit sebelum deployment karena kebijakan penyedia dapat berubah.

## 1. Kelayakan free tier

Arsitektur tidak memerlukan layanan berbayar untuk demo kecil:

- Vercel dapat membangun Next.js langsung dari repository. Hobby ditujukan untuk penggunaan personal/nonkomersial; deployment resmi institusi perlu mengecek kelayakan plan dan kebijakan penggunaan terbaru di [Vercel Hobby plan](https://vercel.com/docs/plans/hobby).
- Supabase Free menyediakan Auth, PostgreSQL, dan private Storage, tetapi project tidak aktif dapat dijeda dan backup harian terkelola tidak termasuk Free. Rujuk [Supabase billing](https://supabase.com/docs/guides/platform/billing-on-supabase), [pricing](https://supabase.com/pricing), dan [database backups](https://supabase.com/docs/guides/platform/backups).
- Email bawaan Supabase bukan jalur produksi umum. Pilot dengan undangan/pemulihan email membutuhkan SMTP institusi atau provider yang disetujui; lihat [production checklist Auth](https://supabase.com/docs/guides/deployment/going-into-prod#auth-rate-limits).

Rp0 berarti tidak ada biaya wajib pada skala demo, bukan jaminan layanan selalu aktif, backup otomatis, atau penggunaan tanpa batas.

## 2. Buat project Supabase

Tindakan berikut mengubah layanan eksternal dan harus dilakukan pemilik project:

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

5. Isi `.env.local` dengan konfigurasi cloud, lalu jalankan satu kali:

```powershell
npm run bootstrap:admin
```

6. Hapus `BOOTSTRAP_ADMIN_PASSWORD` dari environment lokal setelah bootstrap bila tidak akan dipakai lagi. Rotasi secret jika pernah terekspos.

## 3. Konfigurasi Auth

- Nonaktifkan public sign-up; akun dibuat admin.
- Set Site URL ke domain produksi, misalnya `https://fixflow-demo.vercel.app`.
- Tambahkan domain preview hanya bila benar-benar diperlukan. Preview yang memakai database produksi dapat mengubah data nyata; gunakan project terpisah untuk pengujian yang aman.
- Pertahankan email confirmation dan jangan mengendurkan verifikasi hanya untuk menghindari konfigurasi SMTP.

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
| `CSRF_SECRET` | Server only | Acak, minimal 32 karakter. |
| `IDEMPOTENCY_HASH_SECRET` | Server only | Acak dan berbeda dari secret lain. |
| `RATE_LIMIT_HASH_SECRET` | Server only | Acak dan berbeda dari secret lain. |
| `DB_POOL_MAX` | Server only | `3` untuk awal free tier. |

`DATABASE_MIGRATION_URL`, bootstrap credentials, dan migration secret tidak perlu disimpan di Vercel runtime.

5. Deploy. Setelah berhasil, periksa `/api/v1/health`, login, satu alur laporan penuh, akses role yang dilarang, dan signed URL lampiran.

## 5. Preflight sebelum membagikan URL

- `npm ci && npm run verify` lulus pada commit yang dideploy.
- Migration cloud sama dengan repository; tidak ada perubahan manual yang tidak tercatat.
- Public sign-up mati; admin awal sudah mengganti password.
- Bucket `ticket-attachments` tetap private.
- Reporter A tidak dapat membaca ticket/foto Reporter B.
- Admin tidak dapat triage atau memverifikasi.
- Backup logical database serta manifest object Storage berhasil dibuat dan diuji restore di lingkungan terpisah.
- Data demo tidak memakai nama, email, nomor telepon, foto, atau lokasi orang/institusi nyata tanpa izin.

## 6. Backup free tier

Jalankan logical dump berkala dari mesin tepercaya menggunakan connection string direct. Backup database tidak mencakup byte Storage; ekspor object dan manifest metadata secara terpisah. Enkripsi hasil backup, batasi akses, dan uji restore. Jangan menaruh dump atau object privat di repository Git.

## 7. Alternatif hosting

Next.js dapat dipindahkan ke host Node.js lain, tetapi kesetaraan fitur App Router, proxy, timeout, dan environment harus diuji. Supabase dapat tetap menjadi backend. Cloudflare memerlukan adapter/runtime review terpisah; jangan menganggap deployment Next.js Vercel dapat dipindah tanpa perubahan.
