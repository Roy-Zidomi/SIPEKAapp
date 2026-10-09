# Verification Report - Tahap 4: Pengalaman Pelapor dan Pemantauan Layanan

Tanggal: 9 Oktober 2026
Lingkungan: Windows, Node.js 24.18.0, Next.js 16.3.8, Supabase CLI 2.117.0 (stack lokal terisolasi `sipeka-fresh-check`, dibangun ulang dari volume kosong)

## Cakupan

| Area | Perubahan | Bukti |
| --- | --- | --- |
| Progres dan target waktu | Stepper progres di detail laporan. Target per prioritas: Kritis 4 jam, Tinggi 1, Sedang 3, dan Rendah 7 hari kerja. Tenggat disimpan pada laporan saat triage (PRD FR-021, BR-023), Admin dapat mengubah aturan, dan Koordinator dapat merevisi tenggat satu laporan dengan alasan (migration 023) | Unit test status target; integration test: perubahan aturan tidak menggeser tenggat lama, laporan baru memakai aturan baru, revisi beralasan memberi tahu pelapor; backfill laporan lama terverifikasi pada jalur upgrade |
| Filter dan pencarian | Filter prioritas, kategori, gedung, rentang tanggal, dan target waktu; urutan "target paling dekat"; pencarian cepat lintas fasilitas dan helpdesk; nomor lengkap langsung membuka laporan | Integration test filter OVERDUE/DUE_SOON, urutan, dan filter tidak valid; E2E pencarian cepat |
| Penilaian dan laporan lanjutan | Penilaian 1–5 sekali dalam 30 hari setelah ditutup, hanya terlihat oleh pelapor dan Koordinator; penilaian ≤ 2 memberi tahu Koordinator; laporan lanjutan terhubung ke laporan lama (migration 024) | Integration test: penilaian ganda ditolak, teknisi tidak dapat membaca, rujukan tak terlihat ditolak; E2E penilaian dan laporan lanjutan |
| Cegah laporan ganda | "Saya juga mengalami" mengikuti laporan aktif di ruangan; pengikut mendapat notifikasi dan halaman progres tanpa uraian, foto, atau percakapan; Koordinator melihat jumlah terdampak (migration 025) | Integration test privasi, notifikasi pengikut, dan jumlah terdampak; E2E pengikut |
| Riwayat ruangan | Halaman riwayat 90 hari, fasilitas yang sering rusak, peringatan masalah berulang (≥ 3 laporan kategori sama), dan kartu di dashboard Koordinator | Integration test riwayat dan masalah berulang; E2E membuka riwayat ruangan |
| Perbaikan lain | Logout hanya mengakhiri sesi perangkat sendiri; ID ganda pada kotak pencarian cepat | E2E paralel yang sebelumnya gagal karena logout global kini lulus |

## Hasil akhir

| Pemeriksaan | Hasil |
| --- | --- |
| Build database dari volume kosong | Lulus: 25 migration dan seed |
| Jalur upgrade 022 → 025 dengan laporan yang sudah ditriage | Lulus: tenggat terisi dari aturan saat ini ("3 hari kerja") |
| `supabase db lint --level warning --fail-on error` | Lulus |
| Integration test (berurutan) | Lulus: 38 test |
| `npm run verify` | Lulus: lint, type-check, 82 unit/contract test, production build |
| Playwright E2E | Lulus: 23 test, 5 dilewati sesuai desain project |
| Pemeriksaan visual desktop dan ponsel | Tanpa overflow horizontal; tanpa error konsol aplikasi |

## Catatan

- Respons detail laporan kini berisi `target_at` dan `target_basis`. Daftar laporan berisi `target_at` dan `follower_count`.
- Hari libur nasional belum dikecualikan dari hari kerja, dan target tetap berjalan saat laporan berstatus Menunggu.
- PRD BR-024 mengecualikan langganan otomatis atas laporan orang lain. Fitur "Saya juga mengalami" adalah langganan manual atas persetujuan pemilik produk dan tidak memperluas hak baca laporan.
- Penandaan duplikat oleh Koordinator saat triage (PRD FR-022) belum dibuat.
