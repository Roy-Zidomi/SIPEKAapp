# Verification Report - Perbaikan Teknis Kecil

Tanggal: 29 November 2026
Lingkungan: Windows, Node.js 24.18.0, Next.js 16.4.6, Supabase CLI 2.117.0 (stack lokal terisolasi `sipeka-sec-check` pada port 564xx; aplikasi untuk E2E dan pengukuran pada port 3100)

## Cakupan

| Perbaikan | Perubahan | Bukti |
| --- | --- | --- |
| Profil pengguna dibaca sekali per render | `currentActor()` dibungkus React `cache()`. Sebelumnya layout dan halaman masing-masing menjalankan query profil. Panggilan `GET /user` ke Supabase Auth ternyata sudah satu kali per halaman karena memoisasi `fetch` Next.js; yang berlipat adalah query profil ke PostgreSQL | Pengukuran pada build produksi (tabel di bawah) |
| Daftar tiket JSON memakai kueri yang sama dengan halaman daftar | `GET /api/v1/tickets` (fasilitas) dan `GET /api/v1/helpdesk` kini memanggil `listTickets()`. Salinan SQL di route tiket dan modul `helpdesk/queries.ts` dihapus. Kedua daftar menerima filter halaman daftar (prioritas, kategori, gedung, ruangan, tanggal kirim, target, urutan) dan mengembalikan kolom yang sama, termasuk `version`. Peran yang diizinkan dan batas 120 permintaan per menit tidak berubah | E2E memanggil kedua daftar melalui HTTP; OpenAPI memuat filter dan kolomnya |
| Hari libur dikecualikan dari target hari kerja | Migration 031: tabel `app.service_holidays` (RLS: setiap peran membaca, hanya Admin menambah dan menghapus) dan `app.add_working_days` yang melewati hari libur selain Sabtu dan Minggu. Admin mengelolanya di **Layanan › Hari libur layanan**, melalui `GET/POST /api/v1/admin/service-holidays` dan `DELETE /api/v1/admin/service-holidays/{tanggal}`. Setiap penambahan dan penghapusan diaudit | Unit test, uji kontrak migration, integration test, E2E, pemeriksaan visual |

## Pengukuran per muat halaman

Build produksi (`next start`) pada stack terisolasi. Seorang pelapor yang baru mendaftar memuat setiap alamat dua kali, dan kedua muatan memberi angka yang sama. Panggilan Auth dihitung dari log GoTrue, query profil dari `pg_stat_statements`.

| Alamat | Sebelum: `GET /user` | Sebelum: query profil | Sesudah: `GET /user` | Sesudah: query profil |
| --- | --- | --- | --- | --- |
| `/app` | 1 | 2 | 1 | 1 |
| `/app/tickets` | 1 | 2 | 1 | 1 |
| `GET /api/v1/tickets` | 1 | 1 | 1 | 1 |

Route handler bukan bagian dari render React, sehingga `cache()` tidak berpengaruh di sana dan setiap panggilan tetap memeriksa sesi.

## Aturan hari libur

- Hari libur hanya memengaruhi tenggat yang dihitung setelah disimpan, sama seperti perubahan aturan target (PRD FR-021, BR-023). Tenggat laporan yang sudah berjalan tidak bergeser; Koordinator dapat merevisinya dengan alasan.
- Tanggal dapat dicatat dari satu tahun ke belakang sampai dua tahun ke depan menurut hari kampus. Batas belakang melayani laporan yang dikirim sebelum hari libur yang terlambat dicatat lalu ditriage sesudahnya; batas depan menangkap tahun yang salah ketik.
- Satu tanggal hanya dicatat sekali (409 `SERVICE_HOLIDAY_EXISTS`, ditampilkan pada kolom tanggal).
- Hari libur yang belum lewat dapat dihapus bila salah masuk. Yang sudah lewat disimpan sebagai riwayat (409 `SERVICE_HOLIDAY_PASSED`), sama seperti penutupan ruang yang sudah berakhir.
- Hari libur yang jatuh pada Sabtu atau Minggu boleh dicatat agar daftar libur resmi dapat dimasukkan apa adanya; halaman Admin menandainya sebagai akhir pekan yang tidak mengubah hitungan.
- Contoh yang diuji: laporan Jumat 10.00 dengan target 1 hari kerja jatuh tempo Senin 10.00; setelah Senin dicatat sebagai hari libur, laporan baru jatuh tempo Selasa 10.00, sedangkan laporan yang sudah memiliki tenggat tetap Senin 10.00.

## Data hari libur 2027

Sumber: SKB Menteri Agama, Menteri Ketenagakerjaan, dan Menteri PANRB Nomor 1205, 3, dan 2 Tahun 2026 tentang Hari Libur Nasional dan Cuti Bersama Tahun 2027 (ditandatangani 15 September 2026), sebagaimana dimuat Kemenko PMK dan Setneg. Tanggalnya sama pada keempat sumber yang diperiksa (Kemenko PMK, Setneg, ANTARA, Hukumonline), dan nama hari setiap tanggal cocok dengan kalender.

- 18 hari libur nasional dan 8 hari cuti bersama, 26 tanggal berbeda. Tujuh tanggal jatuh pada Sabtu atau Minggu sehingga hitungan hari kerja berkurang 19 hari. Cuti bersama ditandai dengan awalan "Cuti bersama" pada keterangannya.
- Data dimasukkan dengan `scripts/data/service-holidays-2027.sql` melalui `supabase db query`, bukan migration, agar database yang dibangun dari migration (test, CI) tidak berisi hari libur bertanggal. Tanggal yang sudah tercatat dibiarkan, dan hanya tanggal yang ditambahkan yang diaudit. Baris audit tidak memiliki pelaku (tampil sebagai "Sistem") dan mencantumkan SKB sebagai sumber.

| Pemeriksaan (stack terisolasi) | Hasil |
| --- | --- |
| Dijalankan sebelum ada Admin aktif | Ditolak (`created_by` wajib diisi), tidak ada baris yang tertulis |
| Dijalankan pertama kali | 26 tanggal ditambahkan, 26 baris audit dalam satu `request_id` |
| Dijalankan ulang | 0 ditambahkan, 0 baris audit |
| Jumat 5 Maret 2027 10.00 + 1 hari kerja | Selasa 16 Maret 10.00 (melewati Nyepi, Idulfitri, dan cuti bersama 8–15 Maret) |
| Jumat 5 Maret 2027 10.00 + 7 hari kerja | Rabu 24 Maret 10.00 |
| Kamis 31 Desember 2026 10.00 + 2 hari kerja | Rabu 6 Januari 10.00 (melewati Tahun Baru dan Isra Mikraj) |
| Jumat 14 Mei 2027 10.00 + 1 hari kerja | Jumat 21 Mei 10.00 |
| Kamis 23 Desember 2027 10.00 + 1 hari kerja | Senin 27 Desember 10.00 |
| Halaman Layanan Admin (desktop 1280 px dan Pixel 7) | 26 tanggal, 7 bertanda akhir pekan, tanpa geser horizontal |
| Log aktivitas Admin | "Hari libur layanan ditambahkan" oleh "Sistem", rincian memuat sumber SKB |

Produksi (Supabase cloud), 29 November 2026: sebelum impor terdapat 0 hari libur dan satu Admin aktif. Impor menambahkan 26 tanggal dengan 26 baris audit dalam satu batch, dan `app.add_working_days` di produksi memberi hasil yang sama untuk contoh 5 Maret dan 31 Desember di atas.

## Hasil akhir

| Pemeriksaan | Hasil |
| --- | --- |
| ESLint seluruh proyek dan type-check | Lulus |
| Unit/contract test | Lulus: 118 test |
| Integration test (berurutan, melalui role runtime) | Lulus: 52 test, pada database yang dinaikkan dari migration 030 ke 031 |
| Supabase `db lint` schema `app` | Tidak ada temuan |
| Production build | Lulus; rute baru `/api/v1/admin/service-holidays` dan `/api/v1/admin/service-holidays/[day]` |
| Playwright E2E (desktop dan ponsel) | Lulus: 31 test, 13 dilewati sesuai desain project |
| E2E diulang dua kali tanpa reset database | Test baru lulus pada setiap run. Kedua run berjalan sekitar dua kali lebih lambat dan masing-masing gagal pada 3 dan 1 langkah lama (simpan aturan ruang, simpan pemeriksaan kesiapan, unggah foto profil): tombolnya masih "Menyimpan..." saat batas tunggu 5 detik habis, tanpa respons galat. Spec yang terdampak dijalankan ulang dan lulus (7 test) |
| Pemeriksaan visual bagian Hari libur layanan | Desktop 1280 px dan ponsel (Pixel 7) tanpa geser horizontal |

## Catatan

- Fungsi `app.add_working_days` diganti dengan `create or replace`, sehingga hak eksekusinya tetap hanya untuk `fixflow_runtime`.
- Data uji integrasi memakai hari Jumat sekitar 200 hari ke belakang dan menghapus hari liburnya sendiri, sehingga tidak mengubah target laporan lain.
