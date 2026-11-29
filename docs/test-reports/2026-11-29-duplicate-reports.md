# Verification Report - Penandaan Laporan Duplikat (FR-022)

Tanggal: 29 November 2026
Lingkungan: Windows, Node.js 24.18.0, Next.js 16.4.6, Supabase CLI 2.117.0 (stack lokal terisolasi `sipeka-sec-check` pada port 564xx; aplikasi untuk E2E pada port 3100)

## Cakupan

| Area | Perubahan | Bukti |
| --- | --- | --- |
| Penandaan duplikat | Koordinator menolak laporan berstatus **Dikirim** sebagai duplikat dari laporan yang masih berjalan pada layanan yang sama, lewat nomor laporan utama dengan saran dari ruang yang sama (atau kategori yang sama untuk helpdesk jarak jauh). Laporan sumber menjadi **Ditolak** dengan `duplicate_of_ticket_id`, histori, audit `TICKET_DUPLICATE`, dan notifikasi kepada pelapornya (`POST /tickets/{id}/duplicate`) | Unit test skema (tepat satu rujukan, alasan wajib) dan katalog log. Integration test: rujukan ke diri sendiri dan nomor yang tidak ada ditolak, saran memuat laporan utama, nomor diterima tanpa membedakan huruf besar, notifikasi terkirim, jumlah duplikat pada laporan utama. E2E: Koordinator menandai laporan kedua dari halamannya |
| Privasi (BR-024) | Pelapor sumber hanya melihat nomor, judul, dan status laporan utama melalui `app.duplicate_target_summary`, tidak diikutkan otomatis, dan dapat mengikutinya secara manual | Integration test: ringkasan berisi tepat tujuh field, detail laporan utama tetap 404 bagi pelapor sumber, pelapor lain tidak menerima ringkasan, dan mengikuti secara manual tercermin pada ringkasan |
| Integritas (migration 030) | Rujukan hanya diisi sekali, dari laporan **Dikirim** ke laporan terbuka pada layanan yang sama yang bukan duplikat. Rujukan ke diri sendiri, rantai, dan siklus ditolak. Laporan utama dikunci agar dua penandaan bersilang tidak sama-sama berhasil; deadlock yang terjadi dijawab 409 | Integration test: laporan duplikat tidak dapat menjadi laporan utama di aplikasi, dan pembaruan langsung ke database ditolak (`23514`) |

## Hasil akhir

| Pemeriksaan | Hasil |
| --- | --- |
| ESLint seluruh proyek dan type-check | Lulus |
| Unit/contract test | Lulus: 109 test |
| Jalur upgrade migration 030 di atas 29 migration (`supabase migration up`, setara `db push`) | Lulus |
| Build database dari volume kosong | Lulus: 30 migration dan seed |
| `supabase db lint --level warning --fail-on error` | Lulus |
| Integration test (berurutan, melalui role runtime) | Lulus: 51 test |
| Production build | Lulus |
| Playwright E2E (desktop dan ponsel) | Lulus: 26 test, 8 dilewati sesuai desain project |

## Catatan

- Migration 030 perlu diterapkan ke proyek Supabase cloud (`npx supabase db push`) sebelum kode ini di-deploy. Migration ini menambah satu kolom yang boleh kosong, sehingga aplikasi versi lama tetap berjalan setelah migration diterapkan.
- Dua run E2E gagal pada test kalender booking dan landing page karena server sedang lambat: halaman utama butuh 9,9 detik dan API jadwal 5,4 detik, melewati batas tunggu 5 detik. Kedua test lulus ketika diulang dengan beban normal, dan tidak ada kode di area itu yang berubah.
- Ekspor CSV laporan untuk Koordinator memuat kolom **Duplikat dari** dan **Jumlah duplikat**. Keduanya ditambahkan di akhir agar posisi kolom lama tidak bergeser. Integration test ekspor memeriksa kedua kolom pada laporan utama dan laporan duplikatnya.
