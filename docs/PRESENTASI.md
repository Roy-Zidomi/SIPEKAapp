# Panduan Presentasi SIPEKA Campus

Pegangan untuk mempresentasikan SIPEKA Campus: persiapan, naskah demo, rencana cadangan, dan jawaban atas pertanyaan yang sering muncul.

- Aplikasi: https://sipek-app.vercel.app
- Repository: https://github.com/Roy-Zidomi/SIPEKAapp
- Dokumen rancangan: [docs/diagrams](diagrams/README.md) (use case, DFD, ERD, wireframe) dan [panduan pengguna](PANDUAN_PENGGUNA.md)

## Akun demo

Data demo di produksi bersifat fiktif dan dibuat lewat API aplikasi oleh `scripts/seed-demo.ts` (`npm run seed:demo`), sehingga riwayat, notifikasi, dan log aktivitasnya sama seperti pemakaian sungguhan.

| Peran | Nama | Dipakai untuk |
| --- | --- | --- |
| Pelapor | Andi Pratama | Membuat laporan, memantau, memberi penilaian |
| Pelapor | Siti Rahmawati, Budi Santoso, Nadia Putri | Mengikuti laporan, laporan duplikat, helpdesk, booking, peminjaman |
| Koordinator | Dewi Lestari | Triage, penugasan, verifikasi, pengumuman |
| Teknisi | Rudi Hartono (Gedung A, B, GKU; mekanikal, elektrikal, bangunan) | Mengerjakan laporan fasilitas |
| Teknisi | Agus Saputra (TI dan perangkat belajar di semua gedung) | Mengerjakan helpdesk dan gangguan jaringan |
| Administrator | akun Administrator Anda | Booking, peminjaman, akun, log aktivitas |

Email dan kata sandi akun demo ada di file `.env.demo.local` di folder project. File itu tidak ikut ke Git. Jangan menampilkan file itu atau kata sandi di layar.

## Persiapan

Sehari sebelum presentasi:

1. Buka https://sipek-app.vercel.app dan masuk dengan setiap akun di atas. Project Supabase gratis dapat dijeda bila lama tidak dipakai; membuka aplikasi memastikan project tetap aktif.
2. Periksa data yang bergantung waktu:
   - **Pengumuman:** gangguan Wi-Fi Gedung E berlaku 4 hari sejak data demo dibuat. Bila sudah berakhir, terbitkan ulang sebagai Koordinator di menu **Pengumuman** dan tautkan ke laporan Wi-Fi.
   - **Kesiapan ruang:** status siap berlaku 8 jam. Ini justru bisa menjadi aksi langsung saat demo: Teknisi atau Koordinator mengisi pemeriksaan kesiapan.
   - **Booking dan peminjaman:** periksa tanggalnya. Booking yang sudah lewat ditutup otomatis oleh job harian. Untuk mengisi ulang jadwal booking dua minggu ke depan (ruang tambahan, penutupan jadwal, booking disetujui, ditolak, dan menunggu), jalankan `node --env-file=.env.seed.local --import tsx scripts/seed-services-demo.ts`. Skrip itu juga mengisi katalog alat pinjaman (8 jenis alat baru dan puluhan unit) serta contoh peminjaman di setiap tahap, dan aman dijalankan berulang.
3. Siapkan empat profil browser (misalnya profil Chrome terpisah): Pelapor, Koordinator, Teknisi, dan Administrator. Masuk di masing-masing dan biarkan tetap masuk. Batas login adalah 10 kali per 15 menit per jaringan, jadi jangan masuk-keluar berulang saat demo.
4. Siapkan video cadangan `presentasi/demo-sipeka-campus.webm` dan tangkapan layar di `presentasi/shots/`. Putar videonya sekali untuk memastikan bisa diputar di laptop presentasi.

Sesaat sebelum mulai:

- Zoom browser 110–125% agar terbaca dari belakang ruangan.
- Aktifkan mode Jangan Ganggu agar notifikasi pribadi tidak muncul.
- Siapkan koneksi cadangan (hotspot ponsel).

## Naskah demo (±10 menit)

| Waktu | Peran dan halaman | Yang ditunjukkan | Kalimat kunci |
| --- | --- | --- | --- |
| 0:00 | Slide | Masalah dan solusi | Laporan fasilitas sering tercecer di chat; tidak jelas siapa yang mengerjakan dan kapan selesai. SIPEKA menjadi satu pintu untuk laporan fasilitas, helpdesk, kesiapan ruang, booking ruang, dan peminjaman alat. |
| 1:00 | Slide | Empat peran | Setiap peran hanya melihat dan melakukan yang menjadi tugasnya; aturan itu ditegakkan sampai ke database. |
| 1:30 | Pelapor: Ringkasan | Lonceng berangka di pojok kanan atas; buka untuk menunjukkan pengumuman gangguan Wi-Fi Gedung E | Gangguan yang sudah diketahui diumumkan, jadi tidak perlu dilaporkan berulang. |
| 2:00 | Pelapor: Buat laporan | Pilih gedung dan ruangan, isi masalah, lampirkan foto, kirim | Lokasi dipilih dari data induk; foto disimpan privat; laporan langsung mendapat nomor SIPEKA. |
| 3:00 | Koordinator: Laporan | Triage: kategori dan prioritas | Target selesai dihitung otomatis dari prioritas dan hari kerja, melewati hari libur layanan. |
| 3:30 | Koordinator | Tetapkan pelaksana | Hanya teknisi yang mencakup gedung dan bidang laporan yang bisa dipilih. |
| 4:00 | Teknisi: Ringkasan dan detail | Mulai pekerjaan, catat progres, ajukan hasil | Teknisi tidak bisa menutup laporan sendiri. |
| 5:00 | Koordinator | Verifikasi hasil lalu tutup | Penutupan harus melalui pemeriksaan. |
| 5:30 | Pelapor | Penilaian dan riwayat lengkap | Pelapor melihat setiap langkah; penilaian 2 bintang ke bawah langsung diteruskan ke Koordinator. |
| 6:00 | Pelapor: halaman ruang | Buka `/q/<id ruang>` atau pindai label QR | QR di setiap ruang membuka status ruang, laporan aktif, dan tombol lapor dengan lokasi terisi. |
| 6:30 | Pelapor dan Administrator: Booking | Cek ketersediaan 5 jam (ruang menyebut alasannya, Aula GKU bisa 8 jam), jadwal mingguan, ajukan, lalu Admin menyetujui permintaan yang menunggu; pada booking yang sedang digunakan, Pelapor melakukan **Checkout ruang** | Admin yang mengatur ruang, jam, durasi, dan penutupan; jadwal bentrok ditolak oleh database, bukan hanya oleh tampilan. |
| 7:00 | Pelapor dan Administrator: Peminjaman | Alat per nomor seri, serahkan; Pelapor mengirim **Selesai meminjam** dengan foto; Admin melihat label **Dilaporkan selesai** lalu mencatat kondisi | Ada bukti foto dari peminjam sebelum alat diterima; pengingat 48 jam dan peringatan keterlambatan berjalan otomatis. |
| 7:30 | Administrator: Administrasi, Log aktivitas | Reset kata sandi (buka dialognya saja), log aktivitas, ekspor CSV | Semua tindakan tercatat dan tidak dapat diubah. |
| 8:00 | Mana saja | Pilih **Gelap** di bawah menu, lalu tombol di samping logo untuk menciutkan sidebar | Tampilan terang atau gelap, dan sidebar bisa diciutkan menjadi ikon saja; keduanya diingat per perangkat. |
| 8:30 | Slide | Arsitektur, keamanan, pengujian | Angka di bagian berikut. |
| 9:30 | Slide | Keterbatasan dan pengembangan | Lihat bagian tanya-jawab. |

Bila waktu terbatas, cukup tunjukkan siklus laporan (1:30–5:30) ditambah satu fitur pendukung.

## Angka yang bisa disebut

- 4 peran: Pelapor, Koordinator, Teknisi, Administrator.
- 37 migration database, 55 tabel di schema privat `app`, 129 policy Row Level Security.
- Pengujian: 162 unit dan contract test, 60 integration test terhadap database melalui role runtime, dan 30 skenario end-to-end Playwright di desktop dan ponsel.
- CI GitHub Actions menjalankan lint, type-check, unit test, build, lint database, dan integration test di setiap push.
- Biaya Rp0: Vercel Hobby dan Supabase Free.

## Bila ada masalah saat demo

| Gejala | Tindakan |
| --- | --- |
| Halaman pertama lambat terbuka | Tunggu 3–5 detik; server tanpa trafik perlu "bangun" dulu. |
| "Terlalu banyak percobaan" saat masuk | Batas login tercapai. Pakai profil browser yang sudah masuk, atau tunggu 15 menit. |
| Internet atau server bermasalah | Putar video cadangan, lalu lanjutkan dengan tangkapan layar. |
| Project Supabase dijeda | Buka dashboard Supabase dan pilih Restore (beberapa menit). Cegah dengan membuka aplikasi sehari sebelumnya. |

## Pertanyaan yang mungkin muncul

**Apa bedanya dengan grup chat atau Google Form?**
Setiap laporan punya status, pelaksana, target waktu, dan riwayat yang tidak bisa dihapus. Penutupan harus diverifikasi Koordinator, dan pelapor bisa memantau sendiri tanpa bertanya.

**Bagaimana keamanan datanya?**
Peran ditentukan di server, bukan dari data yang dikirim browser. Semua query aplikasi berjalan dengan role database berhak minimum dan Row Level Security, sehingga pelapor tidak bisa membaca laporan orang lain walaupun mengubah permintaan. Setiap perubahan data juga diperiksa CSRF (Origin dan token), dibatasi laju, dan memakai kunci idempotensi. Halaman memakai Content Security Policy dengan nonce. Foto disimpan privat dan hanya dibuka lewat tautan sementara.

**Bagaimana mencegah booking ganda?**
Dengan exclusion constraint PostgreSQL (`bookings_no_active_overlap`) pada rentang waktu booking aktif per ruang. Dua permintaan yang bersamaan tetap tidak bisa sama-sama disetujui, karena database yang menolaknya. Peminjaman alat per aset memakai aturan yang sama.

**Bagaimana kalau pengguna lupa kata sandi?**
Pengguna menghubungi Administrator. Setelah memastikan identitas, Administrator memilih Reset kata sandi, mengisi alasannya, lalu memberikan kata sandi sementara secara langsung. Pengguna wajib menggantinya saat masuk, dan reset tercatat di log. Pemulihan lewat email sengaja tidak dipakai: butuh layanan SMTP berbayar atau berkuota, dan verifikasi langsung oleh Administrator lebih terkendali untuk lingkungan kampus.

**Bagaimana notifikasi bekerja?**
Notifikasi dibuat dalam transaksi yang sama dengan perubahan datanya, lalu dikirim ke inbox aplikasi, Web Push di perangkat, dan email bagi yang mengaktifkannya. Notifikasi hanya ke pihak terkait: laporan baru ke Koordinator, penugasan ke teknisi terpilih, perkembangan ke pelapor.

**Bagaimana jika pekerjaannya dilakukan vendor luar?**
Vendor tidak punya akun. Koordinator memilih vendor sebagai pelaksana, menghubunginya lewat tombol telepon, WhatsApp, atau email di halaman laporan, lalu mencatat progres, hasil, dan foto buktinya. Administrator dapat mengaktifkan aturan agar hasil vendor diverifikasi Koordinator yang berbeda dari pencatatnya; aturan ini ditegakkan sampai ke database.

**Bagaimana target waktu penyelesaian dihitung?**
Dari prioritas: Kritis 4 jam; Tinggi, Sedang, dan Rendah dalam hari kerja kampus. Sabtu, Minggu, serta hari libur yang dicatat Administrator (termasuk libur nasional dan cuti bersama 2027) dilewati. Koordinator dapat mengubah target satu laporan dengan alasan.

**Bagaimana jika laporan yang sama dikirim berkali-kali?**
Pengumuman gangguan memberi tahu masalah yang sudah diketahui. Pelapor dapat memilih "Saya juga mengalami" untuk mengikuti laporan yang ada. Koordinator dapat menandai laporan sebagai duplikat dari laporan utama.

**Bagaimana memastikan aplikasinya benar?**
Lewat pengujian otomatis di tiga lapis (unit, integrasi database, dan end-to-end di browser) yang dijalankan CI di setiap perubahan, ditambah laporan verifikasi per fitur di `docs/test-reports`.

**Kenapa memilih Next.js dan Supabase?**
Next.js menyatukan tampilan dan API dalam satu project TypeScript dan bisa dideploy gratis di Vercel. Supabase menyediakan PostgreSQL penuh dengan Row Level Security, autentikasi, dan penyimpanan file, sehingga aturan akses bisa ditegakkan di database.

**Apa keterbatasannya?**
- Paket gratis: project Supabase bisa dijeda bila tidak aktif, job terjadwal hanya sekali sehari, dan backup otomatis tidak termasuk.
- Notifikasi email memerlukan penyedia SMTP yang belum dikonfigurasi di demo ini.
- Data masih fiktif; pemakaian nyata memerlukan persetujuan kampus atas data dan prosedurnya.

**Apa rencana pengembangannya?**
Masuk dengan akun kampus (SSO), email kampus resmi untuk notifikasi, aplikasi yang bisa dipasang di ponsel (PWA), dashboard analitik pemeliharaan, dan backup terjadwal.
