# Verification Report - E2E Helpdesk dan Kesiapan Ruang

Tanggal: 29 November 2026
Lingkungan: Windows, Node.js 24.18.0, Next.js 16.4.6, Supabase CLI 2.117.0 (stack lokal terisolasi `sipeka-sec-check` pada port 564xx; aplikasi untuk E2E pada port 3100)

## Cakupan

| Area | Skenario E2E | Kriteria PRD |
| --- | --- | --- |
| Helpdesk (`tests/e2e/helpdesk.spec.ts`) | Pelapor memilih kategori perangkat dan kolom lokasi menjadi wajib; memilih LMS lalu mengirim permintaan tanpa lokasi ("Layanan jarak jauh"). Koordinator menemukannya di antrean helpdesk, melakukan triage, dan memilih petugas LMS. Hanya petugas itu yang menerima notifikasi penugasan; ia memulai pekerjaan dan mengajukan hasil. Koordinator menerima hasil, dan pelapor melihat statusnya **Ditutup**. Semua langkah melalui formulir antarmuka | CLS-F08, CLS-AC08, CLS-AC09 |
| Kesiapan ruang (`tests/e2e/readiness.spec.ts`) | Teknisi hanya melihat formulir pemeriksaan untuk ruang di gedung cakupannya. Koordinator mencari GKU-301 dan mencatat pemeriksaan dengan item kritis gagal: status menjadi **Belum siap** dan satu laporan fasilitas terhubung dibuat. Pelapor kemudian melihat status, masa berlaku, dan laporan aktif, tetapi tidak melihat catatan internal, nama pemeriksa, atau formulir pemeriksaan | CLS-F02, CLS-F03, CLS-AC01, CLS-AC02 |

## Perbaikan yang ditemukan selama penulisan test

| Masalah | Perbaikan |
| --- | --- |
| Setiap item checklist kesiapan memakai label radio "Lulus"/"Gagal" dan "Catatan (wajib jika gagal)" yang sama, sehingga pembaca layar tidak tahu item mana yang dimaksud (CLS-AC12) | Setiap item menjadi `fieldset` dengan `legend` berisi nama item, dan label catatan menjadi "Catatan untuk <item>". Tampilan tidak berubah |
| Helper E2E memakai satu alamat jaringan untuk semua login dalam satu worker. Test yang berbagi worker menghabiskan batas 10 login per 15 menit bersama-sama dan gagal dengan 429, tergantung pembagian test | Setiap login dan pendaftaran di test memakai alamat dokumentasi tersendiri. Helper akun staf (`staffAccount`, `activate`) dipindahkan ke `helpers.ts` agar dapat dipakai bersama |

## Hasil akhir

| Pemeriksaan | Hasil |
| --- | --- |
| ESLint seluruh proyek dan type-check | Lulus |
| Unit/contract test | Lulus: 114 test |
| Integration test (berurutan, melalui role runtime) | Lulus: 51 test |
| Production build | Lulus |
| Playwright E2E (desktop dan ponsel) | Lulus: 30 test, 12 dilewati sesuai desain project |
| E2E dua kali berturut-turut tanpa reset database | Lulus kedua kalinya (30 test), tanpa respons 429. Sebelum perbaikan helper, run kedua gagal pada dua test lama karena 429 |

## Catatan

- Kedua alur hanya dijalankan pada project desktop, sama seperti test workflow lain yang mengubah data.
- Judul permintaan helpdesk dibuat unik per run, sehingga test tetap lulus walau database menyimpan data dari run sebelumnya.
- Tidak ada perubahan database atau migration.
