# Verification Report - Prioritas 1: Operasional Administrator dan Ekspor Data

Tanggal: 29 Oktober 2026
Lingkungan: Windows, Node.js 24.18.0, Next.js 16.3.8, Supabase CLI 2.117.0 (stack lokal terisolasi `sipeka-sbx`, dibangun ulang dari volume kosong)

## Cakupan

| Area | Perubahan | Bukti |
| --- | --- | --- |
| Aturan dan penutupan ruang booking | Halaman per ruang untuk aturan, jam operasional, dan fitur, dengan alasan wajib dan pencegahan perubahan yang saling menimpa (`expected_revision`). Penutupan jadwal dengan penanganan bentrok yang eksplisit, notifikasi pemohon, dan riwayat. Persetujuan booking memeriksa ulang kapasitas saat ini (migration 026) | Unit test skema; integration test: revisi lama ditolak, jam operasional dan fitur berlaku pada ketersediaan, bentrok ditolak lalu diselesaikan dengan pembatalan/penolakan beserta notifikasi dan audit, penutupan menolak waktu lampau dan ruang yang sedang dipakai, penghapusan setelah berakhir ditolak, persetujuan melebihi kapasitas ditolak; E2E mengatur aturan lalu menutup dan membuka kembali jadwal |
| Log aktivitas | Halaman khusus Administrator dengan filter kategori, tanggal, dan pelaku, tautan ke booking, peminjaman, dan ruang booking, serta rincian perubahan. Indeks baru untuk penelusuran (migration 027) | Unit test katalog dan filter, termasuk setiap kode aksi tiket dan booking yang disusun dari skema permintaan; integration test filter, urutan, entri job "Sistem", dan Koordinator tidak dapat membaca log; E2E penelusuran per kategori dan pelaku |
| Ekspor CSV | Halaman **Ekspor data**: laporan dan helpdesk untuk Koordinator; booking, peminjaman, dan log aktivitas untuk Administrator. Format Excel (titik koma) atau CSV standar (koma), waktu WIB, batas 366 hari dan 20.000 baris, audit `DATA_EXPORTED`, dan batas 30 ekspor per jam | Unit test format CSV (BOM, CRLF, tanda kutip, netralisasi rumus, tanggal), rentang, dan katalog; integration test isi setiap dataset melalui RLS, termasuk Administrator tidak menerima laporan dan Koordinator tidak menerima log; E2E unduhan dari halaman log, pesan rentang terlalu panjang, dan penolakan ekspor laporan untuk Administrator |
| Perbaikan | Aktivitas triage tercatat sebagai `TICKET_TRIAGE`, tetapi katalog log memakai `TICKET_ACCEPT` sehingga label "Laporan ditriage" dan filter kategorinya tidak berlaku | Unit test baru gagal dengan kode lama dan lulus setelah perbaikan |

## Hasil akhir

| Pemeriksaan | Hasil |
| --- | --- |
| Build database dari volume kosong | Lulus: 27 migration dan seed |
| `supabase db lint --level warning --fail-on error` | Lulus |
| ESLint seluruh proyek dan type-check | Lulus |
| Unit/contract test | Lulus: 106 test |
| Integration test (berurutan, melalui role runtime) | Lulus: 45 test |
| Production build | Lulus |
| Playwright E2E (desktop dan ponsel) | Lulus: 26 test, 8 dilewati sesuai desain project |
| Pemeriksaan visual halaman Ekspor data di desktop dan ponsel | Tanpa overflow horizontal; label format dipersingkat agar tidak terpotong |
| Pemeriksaan isi file CSV | BOM, CRLF, pemisah titik koma dan koma, kutipan JSON pada kolom rincian, serta galat 404/422 dalam format error standar |

## Catatan

- Migration 026 dan 027 perlu diterapkan pada stack lokal lain dan proyek Supabase cloud sebelum fitur ini dipakai di sana.
- `PUT /admin/bookable-resources/{id}/policy` mengembalikan `revision` baru. `POST .../blackouts` mengembalikan penutupan beserta jumlah booking yang dibatalkan (`cancelled`) dan ditolak (`rejected`).
- Ekspor tidak pernah memotong data. Rentang dengan lebih dari 20.000 baris ditolak dengan permintaan untuk mempersempit rentang.
- Kolom "ID peminjaman" berisi UUID lengkap agar cocok dengan halaman peminjaman dan kolom "ID objek" pada ekspor log, serta tetap terbaca sebagai teks di spreadsheet.
- Menonaktifkan ruang booking tetap tidak membatalkan booking mendatang. Untuk ujian, perbaikan, atau renovasi, Administrator memakai penutupan jadwal.
