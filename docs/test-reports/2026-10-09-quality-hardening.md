# Verification Report - Perbaikan Kualitas Tahap 2

Tanggal: 9 Oktober 2026
Lingkungan: Windows, Node.js 24.18.0, npm 11.16.0, Next.js 16.3.8, Supabase CLI 2.117.0 (stack lokal terisolasi `sipeka-fresh-check`)

## Cakupan

| Area | Perubahan | Bukti |
| --- | --- | --- |
| HTTP | Idempotency-Key stabil untuk payload yang hasilnya belum pasti; token CSRF dipakai ulang; Web Push lewat `after()`; outbox menggagalkan delivery yang mustahil terkirim; env invalid menjadi 500 generik; ID non-UUID menjadi 404 | 6 test HTTP baru gagal pada kode lama dan lulus setelah perbaikan; integration test outbox |
| UI | Halaman error, 404, global-error; bug form komentar; skeleton; label enum berbahasa Indonesia; nama pengguna nonaktif bertanda "(nonaktif)"; judul tab per halaman; branding SIPEKA | Integration test `display_name`; pemeriksaan browser halaman 404 |
| Waktu | Input `datetime-local` dibaca sebagai WIB; tanggal daftar diformat dalam WIB | Unit test termasuk zona Berlin/New York; browser `America/New_York` memesan 09.00 dan tersimpan `02:00Z` (09.00 WIB) |
| Domain | Notifikasi teknisi saat dibatalkan/dialihkan; "minta informasi" diblokir untuk laporan kesiapan; satu laporan per aset rusak (migration 017); master data nonaktif tidak membekukan pekerjaan (migration 018); booking/pinjaman kedaluwarsa tidak dapat disetujui; pembuatan/reset akun admin lebih aman | 3 integration test baru gagal pada kode lama; test penonaktifan kategori/resource gagal sebelum migration 018 dengan "Ticket category does not belong to service domain" |
| UI lanjutan | Pagination daftar dan API; dialog konfirmasi aksi final; galeri foto lampiran; tandai semua notifikasi dibaca | Browser: foto termuat, "Batal" mempertahankan booking dan konfirmasi membatalkannya, halaman 2 menampilkan "26–27 dari 27" |
| CSP | `upgrade-insecure-requests` hanya bila Supabase HTTPS | Sebelumnya foto lokal gagal dimuat karena URL Storage http diubah menjadi https |

## Hasil akhir

| Pemeriksaan | Hasil |
| --- | --- |
| Build database dari volume kosong | Lulus: 18 migration dan seed |
| `supabase db lint --level warning --fail-on error` | Lulus |
| Integration test (berurutan) | Lulus: 26 test |
| `npm run verify` | Lulus: lint, type-check, 71 unit/contract test, production build |
| Playwright E2E terhadap stack terisolasi | Lulus: 20 test, 2 dilewati sesuai desain project |
| `npm audit --omit=dev` | 0 kerentanan |

## Catatan

- Respons `POST /api/v1/loans/{id}/return` kini berisi `issue_tickets` (array) menggantikan `issue_ticket`. Respons daftar booking, peminjaman, dan helpdesk kini menyertakan `page`, `page_size`, dan `total`.
- Test tema landing sebelumnya flaky pada server dev yang baru menyala karena klik terjadi sebelum hidrasi; test kini mengulang klik sampai tema berubah.
- Nomor laporan masih berawalan `FF-` dari nama lama; perubahan prefix menunggu keputusan pemilik produk.
