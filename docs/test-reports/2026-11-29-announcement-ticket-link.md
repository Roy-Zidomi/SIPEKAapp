# Verification Report - Laporan Terkait pada Pengumuman

Tanggal: 29 November 2026
Lingkungan: Windows, Node.js 24.18.0, Next.js 16.4.6, Supabase CLI 2.117.0. Pengujian memakai stack lokal terisolasi `sipeka-sec-check` pada port 564xx, dengan aplikasi E2E pada port 3100.

## Cakupan

Pengumuman gangguan kini dapat menyebut laporan yang dipakai tim untuk melacak gangguan itu. Pelapor yang terkena masalah yang sama mengikuti laporan tersebut dan menerima kabarnya, tanpa membuat laporan baru.

| Bagian | Perubahan |
| --- | --- |
| Data | Kolom `ticket_id` pada `app.service_announcements` (migration 034). Fungsi `app.announcement_ticket` membuka nomor, status, serta apakah pembaca pelapornya, sudah mengikuti, atau dapat mengikuti. Fungsi ini hanya menjawab untuk laporan yang ditautkan pengumuman; RLS laporan tidak dilonggarkan |
| Aturan tautan | Hanya Koordinator yang dapat menautkan, karena Administrator tidak dapat membaca laporan. Laporan harus ada (`ANNOUNCEMENT_TICKET_NOT_FOUND`) dan masih berjalan (`ANNOUNCEMENT_TICKET_CLOSED`); peran lain mendapat `ANNOUNCEMENT_TICKET_FORBIDDEN`. Perubahan yang tidak mengganti nomornya mempertahankan tautan, siapa pun yang mengubah. Nomor dibaca dalam huruf besar, dan tautan dapat dilepas. Perubahan tautan tercatat di log aktivitas |
| Tampilan | Isian **Nomor laporan terkait** di formulir pengumuman untuk Koordinator. Baris **Laporan terkait: nomor · status** muncul di halaman Pengumuman serta pada peringatan di formulir laporan, formulir helpdesk, dan halaman ruang. Pelapor mendapat tombol **Ikuti perkembangan**, atau keterangan bahwa ia sudah mengikuti atau bahwa itu laporannya. Koordinator dan pelapor aslinya mendapat tautan ke laporan |
| Mengikuti | Memakai perintah ikuti yang sudah ada beserta aturannya: hanya pelapor, bukan laporan sendiri, bukan perbaikan alat pinjaman, dan laporan masih berjalan |

## Hasil

| Pemeriksaan | Hasil |
| --- | --- |
| ESLint dan type-check | Lulus |
| Unit/contract test | Lulus: 151 test, termasuk normalisasi nomor laporan dan kontrak migration 034 |
| Integration test (berurutan, melalui role runtime) | Lulus: 55 test, pada database yang dinaikkan dari migration 033 ke 034. Skenario baru: Admin ditolak saat menautkan, nomor tak dikenal ditolak, tautan oleh Koordinator, tampilan untuk pelapor asli dan pelapor lain, mengikuti, laporan tetap tidak terbaca oleh pengikut, fungsi tidak menjawab untuk laporan tanpa tautan, perubahan Admin mempertahankan tautan, laporan yang dibatalkan ditolak, dan tautan dapat dilepas |
| Supabase `db lint` schema `app` | Tidak ada temuan |
| Playwright E2E (desktop dan ponsel), 2 worker | Lulus: 35 test, 17 dilewati sesuai desain project. Alur yang diuji: pelapor A melapor di Gedung E → Koordinator menerbitkan pengumuman dengan nomor itu (diketik huruf kecil) → pelapor B melihat laporan terkait di formulir helpdesk lalu memilih **Ikuti perkembangan** → laporan muncul di Ringkasannya → halaman ruang menampilkan bahwa ia sudah mengikuti |
