# Verification Report - Reset Kata Sandi oleh Administrator

Tanggal: 29–30 November 2026
Lingkungan: Windows, Node.js 24.18.0, Next.js 16.4.6, Supabase CLI 2.117.0. Pengujian memakai stack lokal terisolasi `sipeka-sec-check` pada port 564xx, dengan aplikasi E2E pada port 3100.

## Cakupan

SIPEKA tidak lagi memiliki fitur lupa kata sandi lewat email. Pengguna yang lupa kata sandi meminta Administrator mereset akunnya, sehingga pemulihan akun tidak memerlukan SMTP.

| Bagian | Perubahan |
| --- | --- |
| Dihapus | Halaman `/forgot-password`, endpoint `POST /api/v1/auth/password/reset/request` dan `/verify`, schema OTP, tautan **Lupa kata sandi?** di halaman masuk, tautan **Pemulihan Sandi** di footer halaman depan, serta template email recovery Supabase. Supabase Auth tidak lagi mengirim email apa pun untuk aplikasi ini, sehingga custom SMTP di Supabase tidak diperlukan |
| Halaman masuk | Keterangan "Lupa kata sandi? Hubungi Administrator SIPEKA untuk mendapatkan kata sandi sementara, lalu ganti setelah masuk." Pesan untuk email yang sudah terdaftar saat registrasi juga mengarahkan ke Administrator |
| Halaman Administrasi | Tombol **Reset kata sandi** pada setiap akun aktif di **Akun aplikasi**, kecuali akun sendiri. Dialog meminta alasan dan cara memastikan identitas, lalu menampilkan kata sandi sementara satu kali beserta tombol **Salin password**. Selama permintaan berjalan, Escape tidak menutup dialog, agar kata sandi yang sudah berlaku tidak hilang. Akun yang belum mengganti kata sandi sementara bertanda **Wajib ganti kata sandi** |
| Backend | Memakai perintah `reset-credentials` yang sudah ada: kata sandi acak baru, `must_change_password`, dan audit `USER_CREDENTIALS_RESET` beserta alasannya. Tambahan: Administrator tidak dapat mereset akunnya sendiri (`SELF_CREDENTIALS_RESET_FORBIDDEN`) dan mengganti kata sandinya melalui Profil |
| Halaman wajib ganti | Judul menjadi **Ganti kata sandi sementara**, karena dipakai oleh akun baru maupun akun yang direset |
| Database | Tidak ada migration; database cloud tidak berubah |

## Hasil

| Pemeriksaan | Hasil |
| --- | --- |
| ESLint dan type-check | Lulus |
| Unit/contract test | Lulus: 150 test (test schema OTP ikut dihapus) |
| Integration test (berurutan, melalui role runtime) | Lulus: 55 test |
| Playwright E2E (desktop dan ponsel), 2 worker | Lulus: 36 test, 18 dilewati sesuai desain project. Alur baru: Admin tidak melihat tombol reset pada akunnya sendiri dan API menolak reset itu (403) → Admin mereset akun pelapor dengan alasan → kata sandi sementara tampil sekali dan akun bertanda **Wajib ganti kata sandi** → kata sandi lama ditolak di halaman masuk → kata sandi sementara langsung membuka **Ganti kata sandi sementara** → kata sandi baru dapat dipakai masuk → tanda wajib ganti hilang dan reset tercatat di log aktivitas. Halaman `/forgot-password` dan endpoint lamanya menjawab 404 |
| Tampilan | Versi awal menaruh panel reset di dalam baris tabel; di ponsel tabel itu digeser ke samping sehingga teks dan tombol panel terpotong. Panel diganti dialog, lalu diperiksa di desktop, ponsel (Pixel 7), dan tema gelap: seluruh isi, termasuk kata sandi sementara, muat tanpa geser horizontal. Spec reset, publik, dan alur kerja dijalankan ulang setelah perubahan itu: 21 lulus, 3 dilewati sesuai desain |

## Catatan operasional

- Bila satu-satunya Administrator lupa kata sandinya, pengelola menjalankan ulang `npm.cmd run bootstrap:admin:production` dengan `BOOTSTRAP_ADMIN_PASSWORD` baru.
- Bila template Reset password atau custom SMTP pernah diatur di Supabase cloud, pengaturan itu tidak dipakai lagi dan boleh dibiarkan.
- Variable `SMTP_*` di Vercel tetap opsional dan hanya dipakai untuk notifikasi email.
