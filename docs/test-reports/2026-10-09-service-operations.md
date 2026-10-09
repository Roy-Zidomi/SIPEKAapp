# Verification Report - Tahap 3: Operasional dan Fitur Layanan

Tanggal: 9 Oktober 2026
Lingkungan: Windows, Node.js 24.18.0, Next.js 16.3.8, Supabase CLI 2.117.0 (stack lokal terisolasi `sipeka-fresh-check`, dibangun ulang dari volume kosong)

## Cakupan

| Area | Perubahan | Bukti |
| --- | --- | --- |
| Housekeeping harian | Job `GET /api/v1/jobs/housekeeping` (00.00 WIB) mengakhiri booking dan peminjaman yang terlewat (status baru `EXPIRED`), menandai tidak hadir, menyelesaikan booking yang berakhir, melepas aset yang tidak diambil, membersihkan lampiran terbengkalai dari Storage, dan menghapus data teknis kedaluwarsa (migration 019) | 4 integration test; request tanpa atau dengan Bearer salah ditolak 401, request benar mengembalikan ringkasan dan tercatat di audit |
| Siklus aset | Admin mengembalikan aset hasil perbaikan ke daftar tersedia, mengirim aset ke perawatan, atau menghapuskannya; laporan perbaikan terhubung ke asetnya (migration 020) | Integration test aset; E2E pengembalian rusak sampai aset tersedia kembali |
| Katalog | Ruang booking dan jenis alat dapat dinonaktifkan dan diaktifkan kembali | Integration test gagal pada trigger lama ("Equipment type requires an active facility ticket category") dan lulus setelah perbaikan |
| Data induk | Panel admin dapat menambah, mengganti nama, dan menonaktifkan delapan jenis data induk; daftar akun dapat dicari, difilter, dan dipaginasi | Pemeriksaan browser: ruangan dibuat, diganti nama, dinonaktifkan; filter akun |
| Dashboard | Analitik laporan untuk Koordinator dan analitik layanan untuk Admin (7/30/90 hari, WIB); laporan terbaru Pelapor dan tugas aktif Teknisi | Integration test query di bawah RLS; unit test format; pemeriksaan browser per role |
| Jadwal ruang | Kalender mingguan per ruang, klik jam kosong untuk mengisi form; slot orang lain hanya berupa rentang waktu (migration 021) | Integration test privasi; browser zona `America/New_York` memilih 10.00 dan booking tersimpan 10.00 WIB; E2E booking dari kalender |
| Kualitas | Konfirmasi aksi akhir laporan, pesan validasi per kolom dalam bahasa Indonesia, manifest PWA dan ikon, warna tautan aksen, hydration error pada form template kesiapan | Unit test pesan validasi; browser: kolom batas pengembalian ditandai dan fokus; manifest dan ikon tersaji; konsol bersih di halaman utama |

## Hasil akhir

| Pemeriksaan | Hasil |
| --- | --- |
| Build database dari volume kosong | Lulus: 21 migration dan seed |
| `supabase db lint --level warning --fail-on error` | Lulus |
| Integration test (berurutan) | Lulus: 34 test |
| `npm run verify` | Lulus: lint, type-check, 78 unit/contract test, production build |
| Playwright E2E | Lulus: 22 test, 4 dilewati sesuai desain project |
| `npm audit --omit=dev` | 0 kerentanan |

## Catatan

- Respons `POST /api/v1/admin/maintenance/attachments/cleanup` kini juga berisi `expired` dan `failed`.
- `vercel.json` mendaftarkan job kedua. Tidak ada environment variable baru; job memakai `CRON_SECRET` yang sama.
- Keputusan pemilik produk setelah laporan ini: nomor laporan baru berawalan `SIPEKA-` dengan tahun WIB (migration 022; nomor `FF-` lama tidak diubah), dan persetujuan pinjaman tetap langsung mencadangkan aset seperti konsep booking.
