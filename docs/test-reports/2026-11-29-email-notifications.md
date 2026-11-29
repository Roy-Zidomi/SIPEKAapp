# Verification Report - Notifikasi Email

Tanggal: 29 November 2026
Lingkungan: Windows, Node.js 24.18.0, Next.js 16.4.6, nodemailer 10.6.1, Supabase CLI 2.117.0. Pengujian memakai stack lokal terisolasi `sipeka-sec-check` pada port 564xx, dengan Mailpit sebagai server SMTP lokal (port 56425) dan aplikasi E2E pada port 3100.

## Cakupan

PRD bagian 19 membatasi notifikasi pada inbox aplikasi. Bagian 28 baru mengizinkan kanal eksternal bila ada sumber biaya/domain/kuota, persetujuan penerima, dan kebutuhan yang jelas. Kebutuhan ditetapkan pemilik produk. Biaya dan kuota berasal dari provider SMTP yang dipilih pengelola. Persetujuan diberikan oleh setiap pengguna.

| Bagian | Perubahan | Bukti |
| --- | --- | --- |
| Persetujuan | Tabel `app.notification_preferences` (migration 032): nonaktif sampai pengguna memilih, dan hanya pemiliknya yang dapat membaca serta mengubahnya. Panel **Notifikasi email** di halaman Notifikasi memanggil `GET/PUT /api/v1/notifications/email-preference`. Setiap perubahan diaudit sebagai `EMAIL_NOTIFICATIONS_ENABLED` atau `EMAIL_NOTIFICATIONS_DISABLED`, dengan batas 10 perubahan per menit | Kontrak migration, integration test (RLS dan audit), E2E |
| Antrean | Outbox `app.email_deliveries`, satu baris per notifikasi. Baris dibuat trigger pada transaksi yang sama dengan notifikasinya, hanya untuk penerima aktif yang ikut serta. Hanya Admin yang dapat membaca ringkasannya | Kontrak migration, integration test |
| Pengiriman | Dikirim lewat SMTP (nodemailer) setelah respons setiap mutasi dan pada kedua job harian. Alamat, status akun, dan pilihan pengguna dibaca ulang saat kirim | Integration test dengan pengirim tiruan, E2E dengan Mailpit |
| Isi email | Subjek `[SIPEKA] <judul notifikasi>`, sapaan, judul, tautan absolut ke aplikasi, serta alasan pengiriman dengan tautan untuk berhenti. Isi notifikasi tidak ikut terkirim. Header `Auto-Submitted`, `X-Auto-Response-Suppress`, dan `List-Unsubscribe` terpasang | Unit test, E2E, pemeriksaan visual |
| Konfigurasi | Variable `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`. Email nonaktif selama `SMTP_HOST` kosong. Nilai yang tidak valid hanya menonaktifkan email dan menyebut nama variable-nya, tanpa menghentikan aplikasi. Host selain mesin lokal wajib memakai TLS (port 465) atau STARTTLS | Unit test |
| Pemantauan | Panel **Otomasi pengingat** (halaman Peminjaman, khusus Admin) menampilkan isi outbox email, status konfigurasi, dan kolom Email pada riwayat job | Integration test, pemeriksaan visual |
| Retensi | Housekeeping menandai antrean yang lebih tua dari 48 jam sebagai dilewati dan menghapus baris selesai setelah 30 hari | Integration test |

## Aturan pengiriman

- Email hanya memuat judul pemberitahuan, yang berisi nomor laporan, status, atau nama ruang, ditambah tautannya. Isi notifikasi dapat memuat teks yang ditulis orang lain, misalnya judul laporan pada notifikasi "Laporan baru" atau alasan revisi target, sehingga tetap dibaca di aplikasi setelah masuk. Pola ini sama dengan Web Push.
- Kegagalan sementara dicoba lagi setelah 2, 4, 8, lalu 16 menit; percobaan kelima yang gagal mengakhiri pesan. Penolakan permanen dari server (kode 5xx selain 503), misalnya alamat tidak ada, langsung ditandai gagal.
- Server yang tidak terjangkau atau login SMTP yang ditolak tidak menggagalkan pesan. Pesan yang sedang dicoba dijadwalkan ulang, dan sisa antrean menunggu tanpa dihitung sebagai percobaan, agar satu gangguan tidak menghabiskan batas waktu fungsi.
- Pesan yang belum terkirim dalam 48 jam dilewati, karena inbox tetap menyimpannya. Pesan juga dilewati bila penerima sudah berhenti atau akunnya dinonaktifkan sebelum pesan terkirim.
- Pengiriman tidak pernah menunda atau membatalkan tindakan pengguna, sebab berjalan setelah respons dan di luar transaksi bisnis.

## Hasil akhir

| Pemeriksaan | Hasil |
| --- | --- |
| ESLint seluruh proyek dan type-check | Lulus |
| Unit/contract test | Lulus: 129 test. Sebelas di antaranya baru: pengaturan SMTP, isi email dan tautan, klasifikasi galat, jeda percobaan, skema pilihan, dan kontrak migration 032. Test katalog audit juga memeriksa dua aksi baru |
| Integration test (berurutan, melalui role runtime) | Lulus: 53 test, pada database yang dinaikkan dari migration 031 ke 032. Skenario baru mencakup persetujuan dan auditnya, RLS pilihan pengguna, antrean hanya untuk yang ikut serta, hasil terkirim/dicoba ulang/ditolak/kedaluwarsa, jeda saat server tidak terjangkau, berhenti setelah opt-out, pemantauan khusus Admin, dan retensi |
| Supabase `db lint` schema `app` | Tidak ada temuan |
| Production build | Lulus; rute baru `/api/v1/notifications/email-preference` |
| Playwright E2E (desktop dan ponsel) | Lulus: 32 test, 14 dilewati sesuai desain project; dijalankan dua kali berturut-turut tanpa reset database |
| Email nyata melalui SMTP | Koordinator mengaktifkan email lewat antarmuka, pelapor mengirim laporan, lalu Mailpit menerima `[SIPEKA] Laporan baru SIPEKA-…` dari `SIPEKA Campus <no-reply@sipeka.test>` dengan tautan ke laporan dan header `List-Unsubscribe`. Judul laporan tidak ikut. Koordinator lalu menonaktifkan email dari halaman yang sama. Bahwa antrean berhenti setelah opt-out dibuktikan oleh integration test |
| Pemeriksaan visual | Email pada lebar 900 px dan ponsel (Pixel 7); panel Notifikasi email dan panel outbox Admin pada desktop 1280 px dan ponsel; tanpa geser horizontal |

## Catatan

- Di produksi fitur ini baru aktif setelah variable `SMTP_*` diisi di Vercel dan aplikasi di-redeploy. Sebelum itu, panel Notifikasi email memberi tahu bahwa server belum dikonfigurasi, dan inbox serta Web Push berjalan seperti biasa.
- Provider gratis membatasi jumlah email per hari (misalnya Brevo 300 dan Resend 100). Notifikasi "Laporan baru" dikirim ke setiap Koordinator aktif, sehingga volume email bertambah seiring jumlah Koordinator yang mengaktifkan email.
- SMTP untuk kode pemulihan kata sandi tetap dikonfigurasi di dashboard Supabase Auth. Akun provider yang sama boleh dipakai untuk keduanya, dan kuotanya dipakai bersama.
