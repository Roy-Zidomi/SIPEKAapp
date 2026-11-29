# Verification Report - Pengumuman Layanan

Tanggal: 29 November 2026
Lingkungan: Windows, Node.js 24.18.0, Next.js 16.4.6, Supabase CLI 2.117.0. Pengujian memakai stack lokal terisolasi `sipeka-sec-check` pada port 564xx, dengan aplikasi E2E pada port 3100.

## Cakupan

Fitur ini berasal dari daftar usulan 29 Oktober 2026 (pengumuman gangguan layanan) dan tidak diatur PRD. Tujuannya mengurangi laporan dan permintaan helpdesk ganda saat satu gangguan menimpa banyak orang.

| Bagian | Perubahan | Bukti |
| --- | --- | --- |
| Data | Tabel `app.service_announcements` (migration 033) dengan isian berikut: jenis (Gangguan, Pemeliharaan terjadwal, Informasi), judul, keterangan, cakupan gedung atau seluruh kampus, layanan opsional, waktu mulai, berlaku sampai, waktu dan catatan pengakhiran, versi. Jendela berlaku paling lama 31 hari. Setelah diakhiri, baris tidak dapat diubah, juga oleh role pemilik database | Kontrak migration, integration test |
| Hak akses | RLS: setiap akun yang masuk dapat membaca; hanya Koordinator dan Administrator yang menerbitkan dan mengubah, atas nama dirinya. Tidak ada hapus | Integration test |
| API | `GET/POST /api/v1/announcements`, `PATCH /api/v1/announcements/{id}` dengan `expected_version`, `POST /api/v1/announcements/{id}/end`. Mutasi memakai CSRF dan idempotency key | OpenAPI, E2E |
| Tampilan | Banner di setiap halaman `/app`: yang berlaku, ditambah pemeliharaan yang mulai dalam 24 jam. Menu **Pengumuman** memuat formulir staf, bagian Sedang berlaku, Akan datang, dan Riwayat 30 hari. Peringatan juga muncul pada formulir laporan dan helpdesk serta halaman ruang (QR) | E2E, pemeriksaan visual |
| Audit | `ANNOUNCEMENT_PUBLISHED`, `ANNOUNCEMENT_UPDATED` (hanya isian yang berubah), dan `ANNOUNCEMENT_ENDED` (dengan catatan), dalam kategori log baru **Pengumuman layanan** | Unit test katalog, integration test, E2E |

## Aturan

- Pengumuman ditampilkan, tidak dikirim. Tidak ada notifikasi, push, atau email per akun, sesuai aturan bahwa pemberitahuan tidak disebarkan ke semua akun.
- Pengumuman gedung tampil pada formulir untuk gedung itu, apa pun layanannya, misalnya gangguan Wi-Fi juga tampil di formulir laporan fasilitas gedung tersebut. Pengumuman seluruh kampus yang menyebut satu layanan hanya tampil pada formulir layanan tersebut, sehingga pemeliharaan LMS tidak muncul di formulir kerusakan fasilitas.
- Waktu mulai boleh mundur sampai 7 hari untuk gangguan yang baru diumumkan. Waktu selesai harus setelah waktu mulai dan belum lewat. Pengumuman hilang sendiri setelah waktunya habis.
- Perubahan memerlukan versi yang terakhir dibaca, sehingga dua staf yang mengubah bersamaan tidak saling menimpa. Pengumuman yang sudah berakhir atau habis waktunya menjadi riwayat dan tidak dapat diubah.

## Hasil akhir

| Pemeriksaan | Hasil |
| --- | --- |
| ESLint seluruh proyek dan type-check | Lulus |
| Unit/contract test | Lulus: 138 test. Sembilan di antaranya baru: fase, cakupan, dan isian pengumuman, serta kontrak migration 033. Test katalog audit juga memeriksa kategori dan tautan baru |
| Integration test (berurutan, melalui role runtime) | Lulus: 54 test, pada database yang dinaikkan dari migration 032 ke 033. Skenario baru mencakup penolakan untuk pelapor, validasi jendela dan cakupan, urutan dan cakrawala 24 jam, perubahan dengan versi beserta auditnya, pengakhiran dengan catatan, penolakan perubahan setelah berakhir di aplikasi dan database, serta pembatalan pemeliharaan yang belum mulai |
| Supabase `db lint` schema `app` | Tidak ada temuan |
| Production build | Lulus; rute baru `/app/announcements`, `/api/v1/announcements`, `/api/v1/announcements/[announcementId]`, dan `/api/v1/announcements/[announcementId]/end` |
| Playwright E2E (desktop dan ponsel), 2 worker | Lulus: 33 test, 15 dilewati sesuai desain project. Run dimulai dari server dingin, dan selama run tiga pengumuman contoh aktif sehingga banner tampil di setiap halaman yang diuji |
| Pemeriksaan visual | Banner, halaman Pengumuman (formulir staf, Sedang berlaku, Akan datang, Riwayat 30 hari), dan peringatan pada formulir laporan, pada desktop 1280 px dan ponsel (Pixel 7); tanpa geser horizontal |

## Catatan E2E dan jumlah worker

Dengan jumlah worker bawaan Playwright, beberapa run gagal dengan pola yang sama. Tombol masih "Menyimpan…" atau "Memproses…" saat batas tunggu 5 detik habis, tanpa respons galat. Kegagalan ini juga mengenai test lama, misalnya simpan penutupan ruang, simpan pemeriksaan kesiapan, triage helpdesk, ikuti laporan, dan aktifkan email.

- Run 1 (server dingin) gagal pada 5 test, dan run 2 gagal pada 3 test. Keduanya berlangsung 1,6 menit, padahal biasanya sekitar 40 detik; mesin uji sudah memakai 56% CPU sebelum test dimulai.
- Pengukuran langsung pada `next dev` menunjukkan rute mutasinya cepat: PUT preferensi email 418 ms pada akses pertama dan 143 ms sesudahnya, POST pengumuman 308 ms lalu 176 ms. Yang lambat adalah kompilasi halaman pertama (`/app` 4,8 detik).
- Tiga spec yang gagal lulus semua (6 test) bila dijalankan pada server yang sudah hangat. Seluruh suite pada server hangat masih gagal pada 2 langkah dengan 4 worker, tetapi lulus penuh dengan 2 worker dalam waktu yang sama (1,4 menit).

Karena itu `playwright.config.ts` kini memakai 2 worker. Satu server `next dev` dan satu stack Supabase lokal tidak bekerja lebih cepat dengan lebih banyak worker; tambahan worker hanya membuat request antre di belakang kompilasi. Jumlah worker tetap dapat diubah dengan `--workers`.
