# Verification Report - Stabilisasi Tahap 1

Tanggal: 9 Oktober 2026
Lingkungan: Windows, Node.js 24.18.0, npm 11.16.0, Next.js 16.3.8, Supabase CLI 2.117.0 (stack lokal terisolasi `sipeka-fresh-check`, port 554xx)

## Cakupan

- database baru dapat dibangun dari volume kosong (seluruh migration lalu `seed.sql`), setara `supabase db push` ke project cloud baru;
- policy RLS notifikasi booking dan notifikasi assignment Koordinator;
- policy SELECT `tickets` untuk ticket otomatis dari pengembalian alat rusak (Admin) dan temuan kesiapan kritis (Teknisi);
- satu pool koneksi PostgreSQL per instance server pada production;
- dependency production tanpa kerentanan yang diketahui;
- navigasi mobile (drawer, penanda halaman aktif, tombol keluar).

## Temuan yang direproduksi sebelum perbaikan

| Masalah | Bukti |
| --- | --- |
| Migration 007 gagal pada database baru | `supabase start` dari volume kosong: `23503`, kategori `40000000-…-0002` tidak ada. Kategori fasilitas sebelumnya hanya dibuat oleh `seed.sql`, yang berjalan setelah migration dan tidak dijalankan oleh `db push`. |
| Semua aksi booking gagal | Test baru `service-workflows`: `new row violates row-level security policy for table "notifications"`. Di dalam subquery policy, `resource_id` terikat ke `bookings.resource_id`, bukan ke baris notifikasi. |
| Pengembalian alat rusak gagal | `new row violates row-level security policy for table "tickets"`; `INSERT … RETURNING` membutuhkan policy SELECT, sedangkan Admin tidak memilikinya. |
| Temuan kesiapan kritis oleh Teknisi gagal | Error yang sama; `can_read_ticket()` mencari baris yang belum terlihat oleh statement yang sedang menyisipkannya. |
| Pool DB dibuat ulang di production | `tests/database/client.test.ts` gagal pada kode lama (`NODE_ENV=production` menghasilkan dua instance). |

## Hasil setelah perbaikan

| Pemeriksaan | Hasil |
| --- | --- |
| `supabase start` dari volume kosong + `supabase db reset` | Lulus: 15 migration dan seed diterapkan |
| `supabase db lint --level warning --fail-on error` | Lulus: tidak ada schema error |
| Integration test (berurutan) | Lulus: 19 test, termasuk 3 alur baru melalui role `fixflow_runtime` |
| `npm run lint`, `npm run typecheck` | Lulus |
| Unit/contract test | Lulus: 60 test |
| `npm run build` | Lulus dengan Next.js 16.3.8 |
| Playwright E2E terhadap stack terisolasi | Lulus: profil, navigasi mobile, dan alur ticket sampai `CLOSED`. Run pertama melewati batas 30 detik pada alur `CLOSED` karena kompilasi awal `next dev`; batas test tersebut kini 90 detik. |
| `npm audit --omit=dev` | 0 kerentanan |

## Catatan

- Migration 007 diedit (insert kategori fasilitas dengan `ON CONFLICT DO NOTHING`). Database yang sudah menerapkan 007 tidak terpengaruh karena migration tidak dijalankan ulang; database baru kini dapat dibangun.
- `npm audit` masih melaporkan advisory `braces` pada rantai dev-only `eslint-config-next`. Advisory belum memiliki versi perbaikan dan tidak ikut terdeploy.
- Job CI `database` belum dieksekusi di GitHub Actions; langkahnya sama dengan yang dijalankan di stack lokal terisolasi.
