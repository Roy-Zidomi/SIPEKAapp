# Verification Report - Penyelarasan dengan PRD (BR-011, FR-014, FR-016)

Tanggal: 29 November 2026
Lingkungan: Windows, Node.js 24.18.0, Next.js 16.4.6, Supabase CLI 2.117.0 (stack lokal terisolasi `sipeka-sec-check` pada port 564xx; aplikasi untuk E2E pada port 3100)

## Latar belakang

Telaah kode pada 29 November 2026 menemukan dua perilaku yang menyimpang dari PRD tanpa catatan keputusan, yaitu BR-011 dan FR-014. Pemilik produk memilih mengikuti PRD untuk keduanya. Saat FR-014 diuji, ditemukan penyimpangan ketiga pada FR-016. Penyimpangan ini berupa bug yang dialami pelapor.

## Cakupan

| Aturan PRD | Sebelum | Sesudah | Bukti |
| --- | --- | --- | --- |
| FR-016 Komentar pelapor | Setelah laporan ditriage, pelapor tidak dapat berkomentar. `SELECT … FOR UPDATE` ikut menerapkan policy UPDATE pelapor, sehingga baris tiket tidak terbaca dan server menjawab "Laporan tidak ditemukan", padahal form komentar tetap tampil | Komentar pelapor membaca tiket tanpa kunci, karena komentar tidak mengubah tiket. Tindakan yang sudah tidak tersedia dijawab 409 "Status laporan sudah berubah", bukan 404. Form komentar disembunyikan pada laporan yang sudah berakhir | Dua integration test baru gagal pada kode lama dengan "Laporan tidak ditemukan" dan lulus setelah perbaikan |
| FR-014 Pembatalan oleh pelapor | Hanya saat **Dikirim** atau **Perlu informasi** | Juga saat **Ditriage**, selama belum ada pelaksana. Migration 028 memperluas policy UPDATE pelapor dan trigger transisi. Setelah pelaksana ditugaskan, hanya Koordinator yang dapat membatalkan | Unit test daftar status. Integration test: pembatalan laporan Ditriage beserta notifikasi Koordinator, serta penolakan setelah penugasan di aplikasi dan di database |
| BR-011 Pencatat pekerjaan | Koordinator dapat memulai, menunda, mencatat, dan mengajukan hasil penugasan teknisi internal, lalu memverifikasi hasil itu sendiri. Database hanya memeriksa role | Hanya pelaksana aktif yang mencatat pekerjaan: teknisi yang ditugaskan untuk penugasan internal, Koordinator untuk vendor. Aturan yang sama berlaku di server, halaman detail, dan database (`app.can_record_work`, migration 029) | Unit test `canRecordWork`. Integration test: penolakan Koordinator dan teknisi lain di aplikasi dan di database, serta alur vendor lengkap yang dicatat Koordinator. E2E: halaman detail Koordinator dan teknisi |

## Hasil akhir

| Pemeriksaan | Hasil |
| --- | --- |
| ESLint seluruh proyek dan type-check | Lulus |
| Unit/contract test | Lulus: 108 test |
| Jalur upgrade migration 028 dan 029 di atas database berisi data (`supabase migration up`, setara `db push`) | Lulus |
| Build database dari volume kosong | Lulus: 29 migration dan seed |
| `supabase db lint --level warning --fail-on error` | Lulus |
| Integration test (berurutan, melalui role runtime) | Lulus: 50 test |
| Production build | Lulus |
| Playwright E2E (desktop dan ponsel) | Lulus: 26 test, 8 dilewati sesuai desain project. Log server tanpa peringatan atau error |

## Catatan

- Terapkan migration 028 dan 029 ke proyek Supabase cloud (`npx supabase db push --dry-run`, lalu `npx supabase db push`) tepat sebelum kode ini di-deploy. Bila migration sudah berlaku tetapi aplikasi masih versi lama, Koordinator yang menekan tombol kerja pada penugasan internal ditolak database.
- Data lama tidak diubah. Log kerja dan resolusi yang pernah dicatat Koordinator untuk penugasan internal tetap tersimpan, karena trigger hanya memeriksa data baru. Laporan internal yang masih berjalan dilanjutkan oleh teknisinya, atau dialihkan oleh Koordinator.
- Diagram di `docs/diagrams` tetap berlaku. Migration 028 dan 029 tidak menambah tabel atau kolom, dan use case Koordinator sudah berbunyi "Catat pekerjaan vendor".
- Batas login E2E memakai satu alamat acak per worker, dan hitungannya tersimpan di database selama 15 menit. Menjalankan E2E berulang kali ke database yang sama dalam waktu singkat dapat memicu 429. Satu run gagal karena hal ini, dan run ulang pada database baru lulus.
