# Panduan Pengguna SIPEKA Campus

Versi dokumen: 30 November 2026

## 1. Tentang SIPEKA Campus

SIPEKA Campus digunakan untuk pelaporan fasilitas, kesiapan ruang, booking ruang/laboratorium, peminjaman alat, serta helpdesk pembelajaran dan teknologi. Setiap permintaan operasional mempunyai status, riwayat, penanggung jawab, dan pemberitahuan kepada akun yang relevan.

Alur utamanya adalah:

`Pelapor membuat laporan` → `Koordinator memeriksa` → `Teknisi atau vendor mengerjakan` → `Koordinator memverifikasi hasil` → `Laporan ditutup`

Laporan yang baru dikirim masuk ke **antrean Koordinator**, bukan ke halaman Administrator.

### Mulai cepat

1. Buka **https://sipek-app.vercel.app** di browser komputer atau ponsel, lalu pilih **Masuk**.
2. Masuk dengan email dan kata sandi akun Anda. Belum punya akun? Pilih **Daftar sebagai pelapor**; akun Koordinator, Teknisi, dan Administrator dibuat oleh Administrator.
3. Setelah masuk, halaman **Ringkasan** menampilkan hal yang perlu Anda kerjakan. Menu di sisi kiri berbeda untuk setiap peran dan setiap menu bertanda ikon.
4. Di ponsel, menu dibuka dari tombol tiga garis di kiri atas.
5. Ikon lonceng di pojok kanan atas menampilkan notifikasi untuk Anda dan pengumuman gangguan atau pemeliharaan yang sedang berlaku. Angka merah pada lonceng adalah jumlah yang belum Anda lihat.
6. Pilih **Keluar** di bagian bawah menu setelah selesai, terutama pada komputer bersama.

## 2. Peran pengguna

SIPEKA Campus memiliki **4 peran pengguna**.

| Peran | Fungsi utama | Cara memperoleh akun |
| --- | --- | --- |
| Pelapor (`REPORTER`) | Membuat laporan dan memantau laporan miliknya | Dapat mendaftar sendiri melalui halaman registrasi |
| Koordinator (`COORDINATOR`) | Memeriksa laporan, menentukan prioritas, menugaskan pelaksana, dan memverifikasi hasil | Dibuat oleh Administrator |
| Teknisi (`TECHNICIAN`) | Mengerjakan laporan yang ditugaskan dan mencatat hasil pekerjaan | Dibuat oleh Administrator |
| Administrator (`ADMIN`) | Mengelola akun dan data induk sistem | Dibuat melalui proses administrasi/bootstrap |

Setiap akun memiliki satu peran. Administrator dan Koordinator mempunyai tanggung jawab berbeda; akses Administrator tidak otomatis mencakup pekerjaan Koordinator.

### Vendor bukan peran pengguna

Vendor adalah data pihak eksternal dan tidak mempunyai akun login pada versi aplikasi saat ini. Jika pekerjaan diberikan kepada vendor, Koordinator memilih vendor, menghubunginya langsung, lalu mencatat progres serta hasil pekerjaan vendor ke dalam laporan. Vendor tidak menerima notifikasi dari aplikasi.

## 3. Ringkasan hak akses

| Kemampuan | Pelapor | Koordinator | Teknisi | Administrator |
| --- | :---: | :---: | :---: | :---: |
| Mendaftar sendiri | Ya | Tidak | Tidak | Tidak |
| Membuat laporan | Ya | Tidak | Tidak | Tidak |
| Melihat laporan | Milik sendiri | Antrean operasional | Penugasan sendiri | Tidak |
| Melengkapi informasi yang diminta | Ya | Tidak | Tidak | Tidak |
| Menentukan kategori dan prioritas | Tidak | Ya | Tidak | Tidak |
| Menolak laporan dengan alasan | Tidak | Ya | Tidak | Tidak |
| Menugaskan teknisi atau vendor | Tidak | Ya | Tidak | Tidak |
| Memulai dan mencatat pekerjaan | Tidak | Untuk pekerjaan vendor | Ya, pada tugas aktif | Tidak |
| Mengajukan hasil pekerjaan | Tidak | Untuk pekerjaan vendor | Ya, pada tugas aktif | Tidak |
| Menerima atau mengembalikan hasil | Tidak | Ya | Tidak | Tidak |
| Mengelola akun pengguna | Tidak | Tidak | Tidak | Ya |
| Mengajukan booking ruang/lab | Ya | Tidak | Tidak | Memutuskan dan menyelesaikan |
| Mengajukan peminjaman alat | Ya | Tidak | Tidak | Menyetujui, checkout, dan menerima kembali |
| Membuat helpdesk | Ya | Melakukan triage/verifikasi | Mengerjakan jika ditugaskan | Mengelola katalog pendukung |
| Memeriksa kesiapan ruang | Melihat status | Ya | Ya, sesuai cakupan gedung | Mengelola template |
| Melihat data induk sistem | Terbatas sebagai pilihan form | Terbatas sesuai pekerjaan | Terbatas sesuai pekerjaan | Ya |
| Mengatur aturan dan penutupan ruang booking | Tidak | Tidak | Tidak | Ya |
| Melihat log aktivitas | Tidak | Tidak | Tidak | Ya |
| Mengekspor data (CSV) | Tidak | Laporan dan helpdesk | Tidak | Booking, peminjaman, dan log aktivitas |
| Menerbitkan pengumuman gangguan atau pemeliharaan | Tidak (membaca) | Ya | Tidak (membaca) | Ya |
| Mengelola foto profil, nama, dan kata sandi sendiri | Ya | Ya | Ya | Ya |
| Mereset kata sandi pengguna yang lupa | Tidak | Tidak | Tidak | Ya |

### 3.1 Mengelola profil pengguna

Semua peran dapat membuka menu **Profil** untuk:

- memasang, mengganti, atau menghapus foto profil JPG, PNG, atau WebP maksimal 1 MB;
- mengubah nama lengkap yang ditampilkan di aplikasi;
- mengganti kata sandi dengan minimal 12 karakter yang berisi huruf besar, huruf kecil, angka, dan simbol;
- melihat email, peran, status akun, tanggal pendaftaran, tanggal pembaruan, dan ID pengguna.

Foto profil disimpan secara privat dan hanya diberikan melalui tautan sementara. Email, peran, serta status akun tidak dapat diubah sendiri. Hubungi Administrator jika informasi tersebut perlu dikoreksi.

### 3.2 Notifikasi, push browser, dan email

Semua peran memiliki ikon lonceng di pojok kanan atas (di ponsel, di header sebelah foto profil). Angka merahnya adalah jumlah notifikasi yang belum dibaca ditambah pengumuman yang belum dilihat. Pilih lonceng untuk melihat pengumuman yang berlaku dan 15 notifikasi terbaru, dikelompokkan menjadi **Hari ini**, **Kemarin**, dan **Lebih awal**. Setiap notifikasi memiliki ikon sesuai jenisnya (laporan, helpdesk, kesiapan ruang, booking, atau peminjaman), dan yang belum dibaca ditandai titik di sisi kanan. Tab **Belum dibaca** menyaring yang belum dibaca saja. Notifikasi yang dibuka otomatis ditandai dibaca, dan **Tandai semua dibaca** mengosongkan angkanya. Daftar lengkap ada di menu **Notifikasi**. Untuk menerima pemberitahuan saat aplikasi tidak sedang dibuka:

1. buka menu **Notifikasi**;
2. pilih **Aktifkan push**;
3. izinkan notifikasi pada browser.

Gunakan **Tandai semua dibaca** untuk mengosongkan penanda notifikasi baru sekaligus. Push hanya aktif pada browser/perangkat tersebut dan dapat dinonaktifkan dari halaman yang sama. Keluar dari akun akan mencabut subscription browser. **Keluar** hanya mengakhiri sesi di perangkat yang sedang dipakai; sesi di perangkat lain tetap aktif. Jika server belum dikonfigurasi dengan VAPID key atau browser tidak mendukung Web Push, inbox aplikasi tetap berfungsi.

Notifikasi juga dapat dikirim ke email akun Anda. Fitur ini nonaktif sampai Anda sendiri memilih **Aktifkan email** pada bagian **Notifikasi email** di menu **Notifikasi**; alamat tujuan ditampilkan di bagian itu. Setiap email hanya memuat judul pemberitahuan, misalnya nomor laporan dan statusnya, serta tautan untuk membukanya. Isi laporan, komentar, dan alasan tetap dibaca di SIPEKA setelah masuk. Pilih **Nonaktifkan email** untuk berhenti; email yang belum terkirim ikut dibatalkan. Bila server belum dikonfigurasi untuk mengirim email, bagian ini memberi tahu bahwa hanya inbox yang aktif.

Pemberitahuan tidak disebarkan ke semua akun. Contohnya, laporan baru dikirim ke Koordinator, penugasan hanya ke Teknisi terpilih, dan keputusan booking/peminjaman dikirim kembali kepada pemohon.

Untuk peminjaman yang sudah di-checkout, sistem juga membuat pengingat otomatis:

- dalam 48 jam sebelum batas pengembalian, peminjam menerima pengingat;
- setelah batas terlewati, peminjam dan Administrator menerima peringatan keterlambatan;
- setiap tahap hanya dibuat satu kali meskipun job sistem dijalankan ulang.

Pesan selalu tersedia di inbox **Notifikasi**. Agar pesan juga muncul ketika SIPEKA tidak sedang dibuka, aktifkan push pada setiap browser/perangkat yang ingin digunakan, atau aktifkan notifikasi email.

### 3.3 Pengumuman layanan

Gangguan yang sedang ditangani dan pemeliharaan terjadwal diumumkan oleh Koordinator atau Administrator, misalnya "Wi-Fi GKU sedang gangguan" atau "Listrik Gedung C padam untuk pemeliharaan pukul 13.00–15.00". Semua pengguna melihat pengumuman ini di empat tempat:

- pada ikon lonceng di pojok kanan atas selama pengumuman berlaku; pemeliharaan terjadwal sudah tampil satu hari sebelum dimulai. Pengumuman yang belum Anda lihat ikut dihitung pada angka lonceng sampai lonceng dibuka;
- di menu **Pengumuman**, lengkap dengan yang akan datang dan riwayat 30 hari terakhir;
- pada formulir **Buat laporan** dan **Minta bantuan helpdesk**, setelah gedung, ruang, atau jenis layanan dipilih;
- pada halaman ruang yang dibuka dari QR.

Bila masalah Anda sama dengan pengumuman yang berlaku, tim sudah mengetahuinya dan Anda tidak perlu melapor lagi. Pengumuman tidak dikirim sebagai notifikasi, push, atau email per akun.

Pengumuman dapat menyebut **Laporan terkait**, yaitu laporan yang dipakai tim untuk melacak gangguan itu, lengkap dengan statusnya. Pelapor dapat memilih **Ikuti perkembangan** untuk menerima kabar laporan tersebut seperti pelapornya, dan laporan itu lalu muncul di **Ringkasan**. Isi laporan, foto, dan percakapannya tetap hanya terlihat oleh pelapornya dan tim yang menangani.

### 3.4 Tampilan terang, gelap, dan lebar sidebar

Pilih **Terang** atau **Gelap** di bagian bawah menu navigasi, di atas tombol **Keluar**. Di ponsel, pilihan ini ada di menu yang dibuka dari tombol menu di kiri atas. Sebelum Anda memilih, tampilan mengikuti pengaturan perangkat, misalnya otomatis gelap bila perangkat diatur gelap.

Di layar lebar, tombol di samping logo SIPEKA menciutkan sidebar sehingga hanya ikon menu yang tampil, memberi ruang lebih untuk isi halaman. Arahkan kursor ke ikon untuk melihat nama menunya. Tekan tombol yang sama untuk melebarkan sidebar kembali.

Kedua pilihan disimpan di browser dan perangkat yang dipakai, sehingga laptop dan ponsel boleh memakai tampilan berbeda. Halaman depan dan halaman masuk ikut memakai tema yang sama. Hasil cetak, termasuk label QR ruang, selalu terang.

## 4. Panduan Pelapor

### 4.1 Membuat akun

1. Buka halaman **Daftar sebagai Pelapor**.
2. Isi nama lengkap, email, kata sandi, dan konfirmasi kata sandi.
3. Pilih **Daftar sebagai pelapor**.
4. Akun langsung aktif dan pengguna masuk sebagai Pelapor. Registrasi tidak menggunakan OTP.

SIPEKA tidak mengirim email untuk pendaftaran maupun pemulihan kata sandi. Bila lupa kata sandi, hubungi Administrator (lihat "Bagaimana jika lupa kata sandi?" di bagian 11).

### 4.2 Membuat laporan

1. Masuk ke aplikasi.
2. Pilih menu **Buat Laporan**.
3. Pilih gedung, lalu pilih ruangan atau area di gedung tersebut. Bila di ruangan itu sudah ada laporan aktif, daftarnya muncul di bawah pilihan ruangan. Untuk masalah yang sama, pilih **Saya juga mengalami** dan tidak perlu membuat laporan baru.
4. Pilih fasilitas jika fasilitas tertentu diketahui. Kolom ini boleh dikosongkan.
5. Isi ringkasan masalah dan jelaskan gejala atau kondisi yang ditemukan.
6. Tambahkan maksimal 3 foto JPG, PNG, atau WebP jika diperlukan. Ukuran maksimal setiap foto adalah 2 MB.
7. Tandai indikasi mendesak hanya jika memang diperlukan. Prioritas akhir tetap ditentukan Koordinator.
8. Pilih **Kirim laporan**.

Setelah berhasil, laporan mendapat nomor seperti `SIPEKA-2026-000046` dan status **Dikirim**. Tahun pada nomor mengikuti WIB. Laporan yang dibuat sebelum pembaruan ini tetap memakai nomor lama berawalan `FF-`.

### 4.3 Setelah laporan dikirim

Pelapor dapat:

- melihat lima laporan terbaru beserta statusnya pada halaman **Ringkasan**;
- melihat **Progres penanganan** di bagian atas detail laporan: tahap Dikirim → Ditriage → Ditugaskan → Dikerjakan → Verifikasi → Selesai, beserta waktu setiap tahap;
- melihat **target selesai** setelah Koordinator menentukan prioritas, beserta statusnya: sesuai target, mendekati batas, atau melewati target;
- mencari laporan dari kotak **Cari laporan** di menu. Nomor laporan yang lengkap langsung membuka laporannya;
- melihat daftar dan detail laporan miliknya;
- memantau status serta riwayat perubahan;
- membuka bagian detail laporan lewat tab di bawah **Detail masalah**: **Riwayat status**, **Catatan pekerjaan**, **Hasil & verifikasi**, **Percakapan**, dan **Foto**. Angka di samping nama tab adalah jumlah isinya, dan tab yang kosong tidak ditampilkan. Tab yang terbuka otomatis menyesuaikan keadaan laporan: **Hasil & verifikasi** saat menunggu verifikasi, **Percakapan** saat diminta informasi, selain itu **Riwayat status**. Tab yang dipilih tetap terbuka setelah halaman dimuat ulang. Di ponsel, geser deretan tab ke samping untuk melihat tab lainnya;
- membaca catatan yang diperbolehkan untuk Pelapor;
- menambahkan komentar publik;
- mengirim informasi tambahan ketika status **Perlu informasi**;
- membatalkan laporan selama belum ada pelaksana, yaitu ketika berstatus **Dikirim**, **Perlu informasi**, atau **Ditriage**. Setelah teknisi atau vendor ditugaskan, pembatalan hanya dapat dilakukan Koordinator;
- memberi **penilaian** bintang 1–5 dan komentar setelah laporan ditutup. Penilaian hanya dapat diberikan sekali, paling lambat 30 hari setelah laporan ditutup, dan hanya terlihat oleh Koordinator;
- membuat **laporan lanjutan** bila masalah muncul lagi. Lokasi dan judul diisi dari laporan sebelumnya, dan kedua laporan saling terhubung.

Target selesai dihitung sejak laporan dikirim. Kritis 4 jam, Tinggi 1 hari kerja, Sedang 3 hari kerja, dan Rendah 7 hari kerja. Hari kerja adalah Senin–Jumat WIB di luar hari libur yang dicatat Administrator, seperti libur nasional dan cuti bersama. Tenggat disimpan pada laporan saat triage. Jika Administrator mengubah aturan target, tenggat laporan yang sudah berjalan tidak bergeser. Koordinator dapat mengubah tenggat satu laporan dengan alasan, dan Anda menerima notifikasinya.

Laporan yang Anda ikuti melalui **Saya juga mengalami** tampil di halaman **Ringkasan**. Anda menerima notifikasi perkembangannya dan dapat melihat progresnya, tetapi uraian, foto, dan percakapan laporan tetap hanya terlihat oleh pelapornya dan tim yang menangani. Pilih **Berhenti mengikuti** bila tidak lagi relevan.

Jika Koordinator menandai laporan Anda sebagai duplikat, laporan itu berstatus **Ditolak** dan halamannya menampilkan bagian **Ditangani bersama laporan lain** berisi nomor, judul, dan status laporan utama. Anda tidak mengikutinya secara otomatis. Pilih **Ikuti perkembangan laporan utama** bila ingin menerima kabarnya. Uraian, foto, dan percakapan laporan utama tetap tidak terlihat oleh Anda.

Pelapor tidak dapat menentukan prioritas, memilih teknisi/vendor, mencatat pekerjaan teknis, atau menutup laporan sendiri.

### 4.4 Memindai QR ruang

Label QR di pintu atau dinding ruang membuka halaman ruang tersebut. Bila belum masuk, Anda diminta masuk atau mendaftar terlebih dahulu, lalu langsung dibawa kembali ke ruang yang dipindai. Halaman ruang menampilkan:

- status kesiapan ruang beserta waktu pemeriksaan dan masa berlakunya;
- fasilitas yang terdaftar di ruang itu;
- laporan aktif di ruang itu. Bila masalahnya sama, pilih **Saya juga mengalami** agar tidak membuat laporan ganda;
- tombol **Laporkan kerusakan** dan **Minta bantuan teknologi**, dengan lokasi yang sudah terisi;
- tautan **Lihat jadwal** dan **Ajukan booking** bila ruang itu dapat dipesan.

QR hanya berisi alamat ruang. Memindainya tidak memberi akses tambahan, tidak menggantikan check-in booking, dan tidak menampilkan catatan internal maupun identitas petugas pemeriksa.

## 5. Panduan Koordinator

Laporan baru berstatus **Dikirim** tampil pada menu **Laporan** milik Koordinator dengan judul **Antrean operasional**.

Halaman **Ringkasan** Koordinator memuat **Analitik laporan** untuk periode 7, 30, atau 90 hari:

- jumlah laporan masuk dan ditutup, termasuk grafik per hari;
- median waktu triage dan median waktu penyelesaian;
- persentase hasil yang diterima pada verifikasi pertama;
- laporan terbuka per status dan prioritas;
- kategori dan gedung dengan laporan terbanyak;
- persentase laporan yang selesai tepat waktu dan jumlah laporan terbuka yang melewati target;
- skor kepuasan pelapor dan sebarannya;
- ruangan dengan masalah berulang, yaitu kategori yang dilaporkan 3 kali atau lebih dalam 90 hari;
- beban tugas aktif setiap teknisi internal.

Daftar laporan dan helpdesk dapat difilter berdasarkan status, prioritas, kategori, gedung, rentang tanggal kirim, dan target waktu. Daftar juga dapat diurutkan menurut **Target paling dekat**. Setiap baris menandai laporan yang mendekati atau melewati target, serta jumlah orang terdampak bila ada pelapor lain yang mengikuti laporan tersebut.

Halaman **Riwayat ruangan**, dibuka dari lokasi pada detail laporan atau dari halaman kesiapan ruang, merangkum 90 hari terakhir: jumlah laporan masuk, terbuka, dan ditutup, median waktu penyelesaian, fasilitas yang paling sering rusak, peringatan masalah berulang, dan semua laporan di ruangan tersebut.

Penilaian 1 atau 2 bintang dari pelapor dikirim sebagai notifikasi kepada Koordinator agar dapat segera ditindaklanjuti.

Pada laporan terbuka yang sudah ditriage, Koordinator dapat memilih **Ubah target selesai**, misalnya saat menunggu suku cadang dari vendor. Alasan wajib diisi, tercatat di audit, dan dikirim kepada pelapor serta teknisi. Progres laporan kemudian menampilkan keterangan **direvisi Koordinator**.

Median dipakai agar satu laporan yang tertahan lama tidak mengaburkan gambaran umum. Semua tanggal dihitung dalam WIB.

### 5.1 Memeriksa laporan masuk

Koordinator membuka detail laporan, lalu memilih salah satu tindakan:

- **Triage laporan:** memilih kategori dan prioritas;
- **Minta informasi:** mengembalikan laporan kepada Pelapor untuk dilengkapi. Tidak tersedia untuk laporan otomatis dari pemeriksaan kesiapan ruang, karena pelapornya adalah petugas pemeriksa; gunakan komentar untuk berkoordinasi;
- **Tandai duplikat:** menolak laporan baru yang mengulang laporan lain yang masih ditangani. Isi nomor laporan utama, atau pilih dari saran laporan aktif di lokasi yang sama, lalu tulis alasannya. Laporan utama harus dari layanan yang sama dan belum berakhir. Laporan yang sudah ditandai duplikat tidak dapat menjadi laporan utama. Data kedua laporan tidak digabung, dan halaman laporan utama menampilkan jumlah duplikat yang merujuknya;
- **Tolak laporan:** menolak dengan alasan yang tercatat;
- **Batalkan laporan:** membatalkan laporan dengan alasan jika proses tidak dilanjutkan.

### 5.2 Menetapkan pelaksana

Setelah triage, Koordinator dapat:

- memilih teknisi internal yang cakupan gedung dan bidangnya sesuai dengan lokasi serta kategori laporan. Untuk kategori yang tidak terikat gedung, seperti **Learning Management System** dan **Akun Kampus**, cukup bidangnya yang sesuai. Bila tidak ada teknisi yang cocok, formulir menampilkan **Tidak ada teknisi internal untuk laporan ini** beserta tombol **Tugaskan ke vendor**; atau minta Administrator menambah cakupan teknisi di **Administrasi → Data induk → Teknisi → Atur gedung & bidang**;
- memilih vendor eksternal;
- mengganti pelaksana dengan alasan yang tercatat.

Untuk pekerjaan vendor, Koordinator bertindak sebagai pencatat progres dan hasil karena vendor belum memiliki akun login. Alurnya:

1. pilih *Jenis pelaksana: Vendor* lalu vendornya pada **Tetapkan pelaksana**;
2. hubungi vendor. Di **Detail masalah**, bagian **Pelaksana aktif** menampilkan nama kontak vendor beserta tombol **telepon**, **WhatsApp** (untuk nomor ponsel, dengan pesan pembuka berisi nomor laporan), dan **Email**. Kontak ini diisi Administrator di data induk vendor dan hanya terlihat oleh Koordinator;
3. catat **Mulai pekerjaan**, progres, dan **Tunda pekerjaan** dengan alasan *Jadwal vendor* atau *Menunggu suku cadang* bila perlu;
4. setelah vendor selesai, isi **Ajukan hasil** dari laporan vendor dan unggah foto bukti yang dikirim vendor;
5. verifikasi hasilnya. Bila Administrator mengaktifkan aturan **Hasil pekerjaan vendor diverifikasi Koordinator lain**, Koordinator yang mencatat hasil tidak dapat memverifikasinya; Koordinator lain menerima notifikasi dan memeriksanya.

Pekerjaan teknisi internal dimulai, dicatat, dan diajukan oleh teknisi yang ditugaskan; Koordinator tidak dapat mencatatnya atas nama teknisi. Bila teknisi berhalangan, pilih **Ganti pelaksana**.

### 5.3 Memverifikasi hasil

Ketika pelaksana mengajukan hasil, status berubah menjadi **Menunggu verifikasi**. Detail laporan langsung membuka tab **Hasil & verifikasi**, yang menampilkan temuan, tindakan, hasil uji, dan foto bukti hasil (pilih fotonya untuk ukuran penuh), atau alasan bila pelaksana tidak menyertakan foto. Koordinator kemudian dapat:

- **Terima:** hasil diterima dan laporan menjadi **Ditutup**;
- **Kembalikan:** hasil belum diterima dan laporan kembali menjadi **Dikerjakan**.

Laporan tidak dianggap selesai hanya karena teknisi telah mengajukan hasil. Status selesai adalah **Ditutup** setelah verifikasi Koordinator.

Bila aturan verifikasi hasil vendor aktif dan Anda sendiri yang mencatat hasil vendor tersebut, bagian **Tindakan tersedia** menampilkan pemberitahuan sebagai pengganti formulir verifikasi. Koordinator lain yang memverifikasi. Bila tidak ada Koordinator lain, minta Administrator menonaktifkan aturan itu.

### 5.4 Mengekspor data laporan

Menu **Ekspor data** mengunduh laporan fasilitas dan helpdesk sebagai file CSV untuk laporan bulanan atau olahan di spreadsheet. Rentang tanggal mengikuti tanggal laporan dikirim dan terisi bulan berjalan; tombol **Bulan ini** dan **Bulan lalu** mengisinya otomatis.

Setiap baris memuat nomor laporan, judul, domain layanan, kategori, prioritas, status, asal laporan, gedung dan ruangan, pelapor, waktu dikirim, ditriage, mulai dikerjakan, dan ditutup, target selesai beserta statusnya (**Tepat waktu**, **Terlambat**, **Melewati target**, **Berjalan**, atau **Tidak dinilai** untuk laporan yang ditolak atau dibatalkan), pelaksana terakhir, jumlah pengikut, penilaian pelapor, **Duplikat dari** (nomor laporan utama bila laporan itu ditandai duplikat), dan **Jumlah duplikat** (banyaknya laporan lain yang dirujuk ke laporan itu). Uraian, foto, dan percakapan tidak ikut diekspor.

Ketentuan file ekspor, juga untuk ekspor Administrator:

- Format **Excel (titik koma)** langsung terbuka rapi di Excel berpengaturan bahasa Indonesia. Pilih **CSV standar (koma)** untuk aplikasi yang memakai koma sebagai pemisah, misalnya Excel berpengaturan bahasa Inggris.
- Waktu ditulis dalam WIB dengan format `2026-10-09 08:30` agar dapat diurutkan dan dikenali sebagai tanggal.
- Rentang paling lama 366 hari dan paling banyak 20.000 baris. Bila lebih, persempit rentang lalu ekspor per bagian; sistem tidak pernah memotong data diam-diam.
- Teks yang diawali `=`, `+`, `-`, atau `@` diberi tanda petik satu di depannya agar spreadsheet tidak menjalankannya sebagai rumus.
- Setiap ekspor tercatat di log aktivitas sebagai **Data diekspor**, dan satu akun dapat mengekspor paling banyak 30 kali per jam.

### 5.5 Mengumumkan gangguan atau pemeliharaan

Bila beberapa laporan menunjukkan masalah yang sama, atau ada pekerjaan yang akan mengganggu layanan, buka menu **Pengumuman** lalu isi **Terbitkan pengumuman**:

1. pilih jenisnya: **Gangguan**, **Pemeliharaan terjadwal**, atau **Informasi**;
2. tulis judul yang menyebut layanan dan lokasinya, serta keterangan bila perlu (dampak, area terdampak, alternatif sementara);
3. pilih gedungnya, atau **Seluruh kampus**, dan bila relevan satu layanan, misalnya **Teknologi Informasi**;
4. isi waktu mulai dan **Berlaku sampai** dalam WIB. Waktu mulai boleh mundur sampai 7 hari untuk gangguan yang baru diumumkan, dan satu pengumuman berlaku paling lama 31 hari;
5. bila sudah ada laporan yang melacak gangguan itu, isi **Nomor laporan terkait**, misalnya `SIPEKA-2026-000123`. Laporan harus masih berjalan. Pelapor lain lalu dapat mengikutinya dari pengumuman, sehingga tidak membuat laporan baru. Hanya Koordinator yang dapat menautkan laporan; Administrator dapat mengubah isian lain tanpa mengubah tautannya.

Pengumuman gedung tampil pada formulir laporan dan helpdesk untuk gedung itu, apa pun layanannya. Pengumuman seluruh kampus yang menyebut satu layanan hanya tampil pada formulir layanan tersebut; tanpa layanan, tampil di semua formulir. Pengumuman hilang sendiri setelah waktunya habis. Pilih **Ubah** untuk memperbaiki atau memperpanjangnya. Pilih **Akhiri** saat layanan sudah pulih, atau **Batalkan** bila pemeliharaan tidak jadi; catatan penutupan ikut tampil di riwayat. Pengumuman yang sudah berakhir tidak dapat diubah lagi. Penerbitan, perubahan, dan pengakhiran tercatat di log aktivitas.

## 6. Panduan Teknisi

Teknisi melihat pekerjaan yang menjadi penugasannya pada menu **Laporan** dengan judul **Penugasan Anda**. Halaman **Ringkasan** juga menampilkan tugas aktif dengan prioritas tertinggi lebih dahulu. Saat dipilih oleh Koordinator, teknisi tersebut juga menerima notifikasi privat pada menu **Notifikasi**. Teknisi lain tidak menerima notifikasi penugasan itu.

Teknisi dapat:

1. membuka laporan yang ditugaskan;
2. memilih **Mulai pekerjaan**;
3. mencatat pemeriksaan, progres, atau tindakan yang dilakukan;
4. menandai pekerjaan **Menunggu** jika terdapat kendala seperti suku cadang, akses lokasi, atau kebutuhan lain;
5. melanjutkan pekerjaan setelah kendala selesai;
6. mengisi temuan, tindakan, dan hasil uji;
7. menambahkan **Foto bukti hasil**, yaitu kondisi setelah diperbaiki;
8. memilih **Ajukan hasil** agar Koordinator melakukan verifikasi.

Foto bukti hasil dipilih lewat kotak **Pilih foto**, maksimal 3 foto. Di ponsel, kotak itu dapat langsung membuka kamera. Foto yang dipilih tampil sebagai pratinjau dan dapat dihapus dengan tombol silang sebelum dikirim. Foto kamera yang lebih besar dari 2 MB otomatis diperkecil sebelum diunggah, sehingga tidak perlu diedit dulu. Bila tidak ada foto, misalnya karena area tidak boleh difoto atau pekerjaannya berupa perubahan konfigurasi, isi kolom alasan yang muncul sebagai gantinya. Koordinator melihat foto bukti di tab **Hasil & verifikasi** saat memeriksa hasil, dan pelapor juga dapat melihatnya di halaman laporan. Semua foto laporan, pekerjaan, dan hasil juga terkumpul di tab **Foto**.

Teknisi hanya dapat bertindak pada penugasan aktif miliknya. Teknisi tidak dapat melakukan triage, mengganti pelaksana, memverifikasi hasil sendiri, atau mengelola akun.

## 7. Panduan Administrator

Administrator menangani administrasi sistem, bukan alur operasional laporan.

Melalui halaman **Administrasi**, Administrator dapat:

- membuat akun Pelapor, Koordinator, Teknisi, atau Administrator;
- menentukan satu atau beberapa gedung kerja dan bidang penanganan saat membuat akun Teknisi;
- memperbarui cakupan gedung dan bidang teknisi internal melalui data induk Teknisi;
- mencari akun berdasarkan nama atau email, lalu memfilter berdasarkan peran dan status;
- mengaktifkan atau menonaktifkan akun;
- mereset kata sandi pengguna yang lupa kata sandinya;
- menambah, mengganti nama, serta menonaktifkan atau mengaktifkan kembali gedung, ruangan, kategori fasilitas, fasilitas, domain layanan, kategori laporan, vendor, dan teknisi vendor;
- menjaga data referensi yang dipakai pada form dan proses penugasan tetap valid.

Untuk mereset kata sandi:

1. Pastikan dulu bahwa yang meminta memang pemilik akun, misalnya dengan kartu mahasiswa atau kartu pegawai.
2. Cari akunnya di **Akun aplikasi**, lalu pilih **Reset kata sandi**.
3. Isi alasan dan cara memastikan identitas, lalu pilih **Reset sekarang**.
4. Kata sandi lama langsung tidak berlaku, dan SIPEKA menampilkan kata sandi sementara satu kali. Berikan langsung kepada pemilik akun, bukan lewat grup atau kanal umum.

Saat masuk dengan kata sandi sementara, pemilik akun langsung diminta membuat kata sandi baru. Sampai saat itu, akunnya bertanda **Wajib ganti kata sandi**. Setiap reset tercatat di log aktivitas. Administrator mengganti kata sandinya sendiri melalui **Profil**. Bila seorang Administrator lupa kata sandinya, Administrator lain dapat mereset akunnya. Bila tidak ada Administrator lain, pengelola sistem menjalankan ulang bootstrap admin.

Halaman **Ringkasan** Administrator memuat **Analitik layanan**: jumlah booking dan peminjaman, tingkat persetujuan dan tidak hadir, ruang yang paling banyak dipakai, alat yang paling banyak diminta, status aset, dan hasil perapian otomatis terakhir.

Data induk tidak pernah dihapus. Data yang dinonaktifkan tidak lagi muncul sebagai pilihan pada form baru, sedangkan laporan, booking, dan peminjaman yang sudah berjalan tetap dapat diselesaikan. Teknisi internal dibuat otomatis saat Administrator membuat akun dengan peran Teknisi; formulir data induk Teknisi dipakai untuk teknisi dari vendor.

Halaman **Layanan** dipakai untuk mengelola katalog layanan:

- target waktu penyelesaian per prioritas, dalam jam atau hari kerja. Perubahan hanya berlaku untuk laporan yang ditriage setelahnya;
- **hari libur layanan**, seperti libur nasional, cuti bersama, atau libur kampus. Target dalam hari kerja melewati tanggal ini selain Sabtu dan Minggu. Hari libur dapat dicatat paling lama satu tahun ke belakang dan paling jauh dua tahun ke depan, dan hanya berlaku untuk tenggat yang dihitung setelah disimpan. Hari libur yang belum lewat dapat dihapus bila salah masuk; yang sudah lewat disimpan sebagai riwayat. Libur nasional dan cuti bersama 2027 sudah tercatat sesuai SKB 3 Menteri; daftar tahun berikutnya dicatat setelah SKB-nya terbit, biasanya pada bulan September;
- **Verifikasi hasil vendor**: bila diaktifkan, hasil pekerjaan vendor yang dicatat seorang Koordinator harus diverifikasi Koordinator lain, sehingga pencatat dan pemeriksa adalah orang yang berbeda. Aturan ini nonaktif secara bawaan. Aktifkan hanya bila ada minimal dua Koordinator aktif; halaman ini memperingatkan bila Koordinator aktif kurang dari dua. Setiap perubahan memerlukan alasan dan tercatat di log aktivitas. Hasil teknisi internal tidak terpengaruh;
- template checklist kesiapan ruang;
- ruang yang dapat dipesan. **Kelola aturan & penutupan** membuka aturan, jam operasional, fitur, dan penutupan jadwal setiap ruang (lihat 7.5). Untuk ujian, perbaikan, atau renovasi, pakai penutupan jadwal. Menonaktifkan ruang hanya mengeluarkannya dari katalog; booking mendatang tetap berlaku;
- jenis alat dan aset serial pinjaman.

Administrator tidak melihat antrean laporan, tidak melakukan triage, tidak menugaskan teknisi, dan tidak memverifikasi hasil. Untuk menjalankan pekerjaan tersebut harus digunakan akun dengan peran Koordinator.

### 7.1 Kesiapan ruang

- Semua peran dapat melihat status terakhir dan masa berlaku pemeriksaan ruang.
- Koordinator dapat memeriksa semua ruang; Teknisi hanya ruang pada gedung cakupannya.
- Seluruh item checklist wajib dicatat. Temuan kritis otomatis membuat laporan fasilitas yang dapat ditriage Koordinator.
- Administrator membuat versi template checklist dan menghubungkannya ke ruangan.

### 7.2 Booking ruang atau laboratorium

**Siapa mengatur ketersediaan ruang.** Administrator menentukan ruang mana yang dapat dipesan dan aturannya di **Layanan → Ruang yang dapat dipesan**: menambah ruang lewat **Tambah ruang booking**, lalu **Kelola aturan & penutupan** untuk mengatur kapasitas, durasi minimum dan maksimum, batas waktu pengajuan, batas pembatalan, jendela check-in, jam operasional per hari, fitur ruang, serta **penutupan jadwal** (misalnya ujian atau renovasi). Menonaktifkan ruang mengeluarkannya dari katalog. Pelapor tidak mengatur ketersediaan; Pelapor mengajukan, dan Administrator menyetujui atau menolak.

Ruang dianggap **tersedia** untuk waktu yang diminta bila semua syarat ini terpenuhi: durasinya di antara batas minimum dan maksimum ruang, kapasitasnya cukup untuk jumlah peserta, waktunya di dalam jam operasional pada hari yang sama, tidak bertabrakan dengan penutupan jadwal, dan tidak bertabrakan dengan booking lain yang sudah disetujui. Setelah **Cek ketersediaan**, ruang yang tidak dapat dipilih menampilkan alasannya, misalnya *Durasi 5 jam melebihi batas ruang ini, maksimal 4 jam*, *Di luar jam operasional hari itu*, *Ruang ditutup sementara*, atau *Sudah dibooking pada waktu tersebut*. Ruang dengan kapasitas lebih kecil dari jumlah peserta tidak ditampilkan.

1. Pelapor memilih **Booking**, memeriksa slot, lalu mengajukan waktu, jumlah peserta, dan tujuan. Di bawah daftar ruang tersedia jadwal mingguan ruang terpilih. Klik jam kosong untuk mengisi waktu mulai dan selesai secara otomatis; jam yang sudah terisi, sedang diajukan, atau ditutup tidak dapat dipilih.
2. Administrator meninjau permintaan dan menyetujui atau menolak.
3. Pelapor melakukan check-in pada jendela waktu yang ditetapkan.
4. Setelah selesai memakai ruang, Pelapor mengisi **Selesai menggunakan ruang** di halaman booking: mencentang tiga konfirmasi (ruang sudah dirapikan; lampu, AC, proyektor, dan perangkat lain sudah dimatikan; tidak ada barang tertinggal), menulis catatan kondisi ruang bila perlu, lalu memilih **Checkout ruang**. Booking langsung berstatus **Selesai**, konfirmasi dan catatannya tercatat di riwayat booking, dan Administrator menerima notifikasi. Bila ada fasilitas yang rusak, pilih **Laporkan kerusakan di ruang ini** untuk membuka formulir laporan dengan lokasi terisi.
5. Bila Pelapor lupa checkout, Administrator dapat memilih **Selesaikan booking**; booking yang sedang digunakan juga ditutup otomatis setelah waktunya berakhir. Administrator menandai **Tidak hadir** bila Pelapor tidak check-in.

Menu **Booking** → **Lihat jadwal ruang** menampilkan jadwal mingguan setiap ruang untuk Pelapor dan Administrator: slot terisi, slot yang menunggu persetujuan, waktu ruang ditutup beserta alasannya, dan jam operasional. Nama pemesan dan tujuan booking orang lain tidak ditampilkan; booking milik sendiri ditandai **Anda**.

Database menolak dua booking aktif yang bertabrakan pada resource sama. Pembatalan mandiri Pelapor mengikuti batas waktu; setelah batas itu, hubungi Administrator.

Sistem merapikan booking setiap malam sekitar pukul 00.00 WIB. Permintaan yang belum diputuskan sampai waktu mulai menjadi **Kedaluwarsa**. Booking disetujui yang tidak di-check-in sampai jendela check-in tutup menjadi **Tidak hadir**. Booking yang sedang digunakan menjadi **Selesai** setelah waktunya berakhir. Riwayat mencatat perubahan ini atas nama **Sistem**, dan Pelapor menerima notifikasi untuk booking yang kedaluwarsa atau tidak hadir. Ajukan booking baru bila ruang masih dibutuhkan.

### 7.3 Peminjaman alat

1. Pelapor memilih jenis, jumlah, periode, dan tujuan peminjaman.
2. Administrator memilih unit aset fisik yang sesuai lalu menyetujui permintaan.
3. Administrator mencatat penyerahan melalui **Serahkan alat**.
4. Setelah selesai memakai alat, Pelapor mengisi **Selesai meminjam** di halaman peminjaman: lampirkan **foto bukti alat** (wajib, 1–3 foto; foto besar dari kamera diperkecil otomatis), tulis kondisi alat dan catatan, lalu pilih **Kirim laporan selesai**. Administrator menerima notifikasi, daftar peminjaman menampilkan label **Dilaporkan selesai**, dan halaman peminjaman menampilkan bagian **Laporan selesai dari pemohon** beserta fotonya. Laporan ini dikirim sekali dan tidak dapat diubah.
5. Pelapor menyerahkan alat ke petugas. Administrator memeriksa alat dan foto laporan, lalu mencatat kondisi setiap aset melalui **Selesaikan pengembalian**. Peminjaman baru selesai setelah langkah ini.

Aset rusak masuk status **Perawatan** dan sistem membuat satu laporan fasilitas untuk setiap aset rusak, sesuai kategori dan lokasi asal aset tersebut. Pada halaman **Layanan**, inventaris menampilkan laporan perbaikan untuk setiap aset dalam perawatan. Setelah laporan ditutup dan aset diperiksa, Administrator memilih kondisi aset lalu menekan **Siap dipinjam** agar aset kembali dapat dialokasikan. Administrator juga dapat mengirim aset yang tersedia ke perawatan atau menghapuskan aset yang tidak dapat diperbaiki. Aset yang sedang dipesan atau dipinjam hanya berubah melalui proses peminjamannya.

Permintaan yang belum diputuskan sampai batas pengembalian, atau sudah disetujui tetapi alatnya tidak diambil sampai batas itu, menjadi **Kedaluwarsa** pada perapian malam. Aset yang sudah dialokasikan kembali tersedia untuk peminjam lain, dan Administrator menerima notifikasi.

Peminjam sebaiknya mengembalikan alat sebelum waktu yang tercantum. Sistem mengirim pengingat maksimal 48 jam menjelang batas dan peringatan bila batas terlewati; notifikasi bukan pengganti prosedur serah-terima fisik dengan Administrator.

Pada daftar peminjaman, kondisi tenggat ditampilkan sebagai **Tenggat aman**, **Jatuh tempo 48 jam**, atau **Terlambat**. Kondisi ini hanya berlaku saat status proses masih **Sedang dipinjam**. Pelapor dan Administrator dapat memfilter daftar berdasarkan kondisi tenggat, sedangkan Administrator juga melihat jumlah jatuh tempo dan terlambat pada halaman ringkasan serta pusat tindakan peminjaman.

Bagian **Otomasi pengingat** hanya terlihat oleh Administrator. Bagian ini menunjukkan kesehatan job harian, waktu dan durasi eksekusi terakhir, jumlah notifikasi, serta ringkasan antrean pengiriman Web Push dan email. Ringkasan email juga memberi tahu bila SMTP belum dikonfigurasi atau ada variable SMTP yang tidak valid. Status **Perlu diperiksa** berarti Administrator perlu memeriksa Vercel Cron, `CRON_SECRET`, atau log fungsi. Detail penerima dan kunci perangkat tidak pernah ditampilkan pada panel ini.

### 7.4 Helpdesk pembelajaran dan teknologi

Pelapor menggunakan menu **Helpdesk** untuk masalah akun kampus, Wi-Fi, LMS, software laboratorium, atau perangkat pembelajaran. Lokasi wajib untuk kategori yang terkait jaringan/perangkat fisik dan opsional untuk layanan jarak jauh seperti akun atau LMS.

Alurnya tetap: Pelapor mengajukan → Koordinator triage/menugaskan → Teknisi terpilih mengerjakan → Koordinator memverifikasi. Antrean helpdesk dipisahkan dari laporan fasilitas, tetapi status dan kontrol aksesnya sama.

### 7.5 Aturan ruang dan penutupan jadwal

Pada halaman **Layanan**, pilih **Kelola aturan & penutupan** pada ruang yang dapat dipesan.

Bagian **Aturan dan jam operasional** memuat nama, jenis, deskripsi, kapasitas, durasi minimum dan maksimum, batas waktu pengajuan, batas pembatalan mandiri, jendela check-in, jam operasional per hari, dan fitur ruang. Hari yang tidak dicentang tertutup untuk booking. **Alasan perubahan** wajib diisi dan tercatat di log aktivitas.

- Aturan baru berlaku untuk pengajuan berikutnya. Booking yang sudah disetujui tidak berubah.
- Permintaan yang masih menunggu diperiksa ulang terhadap aturan baru saat disetujui. Permintaan di luar jam operasional atau durasi yang baru tampil sebagai slot yang tidak tersedia, dan permintaan dengan peserta melebihi kapasitas baru disebutkan jumlahnya. Tolak permintaan tersebut atau sesuaikan kembali aturannya.
- Bila Administrator lain menyimpan perubahan lebih dulu, sistem meminta halaman dimuat ulang agar perubahan tersebut tidak tertimpa.

Bagian **Penutupan jadwal** menutup ruang pada rentang waktu tertentu, misalnya untuk ujian, perbaikan, atau acara kampus:

1. Isi waktu **Mulai** dan **Selesai**, paling lama 366 hari, serta **Alasan**. Alasan ditampilkan kepada pemohon pada jadwal ruang.
2. Bila rentang itu mengenai booking yang sudah disetujui atau permintaan yang menunggu, penutupan ditolak dan sistem menyebutkan jumlahnya. Centang **Batalkan booking yang bentrok pada rentang ini dan beri tahu pemohonnya** untuk melanjutkan. Booking yang disetujui dibatalkan, permintaan yang menunggu ditolak, keduanya dengan alasan "Ruang ditutup: …", dan setiap pemohon menerima notifikasi.
3. Penutupan tidak dapat dimulai pada waktu yang sudah lewat dan tidak dapat mengenai booking yang sedang digunakan (sudah check-in). Selesaikan booking tersebut terlebih dahulu atau mulai penutupan setelahnya.

Penutupan yang sedang berlaku atau dijadwalkan dapat dihapus melalui **Hapus**. Ruang langsung dapat dipesan kembali, tetapi booking yang sudah dibatalkan tidak dipulihkan. Penutupan yang sudah berakhir disimpan sebagai riwayat. Halaman yang sama menampilkan booking mendatang di ruang tersebut.

### 7.6 Log aktivitas

Menu **Log aktivitas** menampilkan jejak setiap tindakan penting, terbaru di atas: waktu, pelaku dan perannya, aktivitas, objek, serta **Rincian perubahan**. Log dapat difilter berdasarkan kategori, rentang tanggal, dan pelaku (nama, email, atau "Sistem" untuk proses otomatis). Booking, peminjaman, dan ruang booking dapat dibuka langsung dari log.

Log tidak dapat diubah atau dihapus. Isi laporan tidak ditampilkan karena Administrator tidak membaca laporan; log hanya mencatat bahwa tindakan pada laporan terjadi.

### 7.7 Ekspor data

Menu **Ekspor data**, atau tombol **Ekspor log (CSV)** pada log aktivitas, mengunduh file CSV:

- **Booking ruang**, menurut waktu mulai penggunaan: ruang, pemohon, tujuan, peserta, waktu dan durasi, status, keputusan, pembatalan, check-in, dan waktu selesai digunakan.
- **Peminjaman alat**, menurut waktu mulai peminjaman: peminjam, alat yang diminta, aset yang dialokasikan, keputusan, serah terima, pengembalian, keterlambatan, dan kondisi aset saat kembali.
- **Log aktivitas**, menurut waktu aktivitas, dapat dibatasi pada satu kategori.

Format dan batasnya sama dengan ekspor Koordinator (lihat 5.4). Ekspor laporan dan helpdesk hanya tersedia untuk Koordinator.

### 7.8 Label QR ruang

Pilih **Cetak label QR** pada halaman **Kesiapan ruang** (untuk gedung yang sedang difilter), atau **Cetak label QR ruang ini** pada halaman sebuah ruang. Halaman **Label QR ruang** menampilkan satu label per ruang aktif, berisi kode QR, kode dan nama ruang, gedung, petunjuk singkat, serta alamat tertulis bagi yang tidak dapat memindai. Pilih **Cetak label** untuk mencetak di kertas A4. Navigasi tidak ikut tercetak, label tersusun dua per baris, dan kode QR berukuran sekitar 4,5 cm.

Alamat pada label memakai alamat aplikasi yang sedang berjalan, jadi cetak label dari aplikasi produksi. Label tetap berlaku selama ruangnya ada. Ruang yang dinonaktifkan tidak lagi muncul untuk dicetak, dan pemindaian labelnya berakhir di halaman tidak ditemukan.

## 8. Arti status laporan

| Status pada layar | Arti | Pihak yang perlu bertindak berikutnya |
| --- | --- | --- |
| Dikirim | Laporan baru berhasil dibuat | Koordinator |
| Perlu informasi | Koordinator meminta data tambahan | Pelapor |
| Ditriage | Kategori dan prioritas sudah ditentukan | Koordinator menetapkan pelaksana |
| Ditugaskan | Teknisi atau vendor sudah dipilih | Teknisi, atau Koordinator untuk vendor |
| Dikerjakan | Pekerjaan sedang berjalan | Pelaksana aktif |
| Menunggu | Pekerjaan tertunda karena kendala | Pelaksana aktif setelah kendala selesai |
| Menunggu verifikasi | Hasil pekerjaan sudah diajukan | Koordinator |
| Ditutup | Hasil diterima dan proses selesai | Tidak ada tindakan lanjutan |
| Ditolak | Laporan tidak diterima dengan alasan | Tidak ada tindakan lanjutan |
| Dibatalkan | Proses dihentikan dengan alasan | Tidak ada tindakan lanjutan |

Status **Ditutup**, **Ditolak**, dan **Dibatalkan** adalah status akhir.

## 9. Contoh alur pekerjaan internal

1. Pelapor mengirim laporan lampu mati.
2. Laporan berstatus **Dikirim** dan muncul pada antrean Koordinator.
3. Koordinator menentukan kategori serta prioritas sehingga status menjadi **Ditriage**.
4. Koordinator memilih Teknisi A sehingga status menjadi **Ditugaskan**.
5. Teknisi A memulai pekerjaan sehingga status menjadi **Dikerjakan**.
6. Teknisi mencatat tindakan dan mengajukan hasil sehingga status menjadi **Menunggu verifikasi**.
7. Koordinator memeriksa hasil.
8. Jika diterima, status menjadi **Ditutup**. Jika dikembalikan, status kembali menjadi **Dikerjakan**.

## 10. Komentar dan informasi yang terlihat

- Pelapor hanya dapat membuat komentar yang terlihat pada laporan miliknya.
- Koordinator dan Teknisi dapat memilih komentar publik atau internal tim.
- Catatan internal tidak ditampilkan kepada Pelapor.
- Jangan memasukkan kata sandi, data pribadi sensitif, atau informasi yang tidak relevan ke dalam komentar dan foto.

## 11. Pertanyaan umum

### Mengapa laporan tidak terlihat pada akun Administrator?

Karena laporan dikirim ke antrean Koordinator. Administrator hanya mengelola akun dan data induk.

### Apa yang terjadi jika belum ada akun Koordinator?

Laporan tetap tersimpan dengan status **Dikirim**, tetapi belum ada peran yang dapat melakukan triage. Administrator perlu membuat dan mengaktifkan akun Koordinator.

### Mengapa Teknisi belum melihat laporan?

Teknisi baru melihat laporan setelah Koordinator melakukan triage dan menugaskannya kepada teknisi tersebut. Pastikan juga Administrator sudah memberikan cakupan gedung dan bidang yang sesuai; teknisi di luar cakupan tidak muncul sebagai pilihan Koordinator.

### Siapa yang menentukan laporan sudah selesai?

Koordinator. Teknisi hanya mengajukan hasil; laporan baru selesai setelah Koordinator menerima hasil dan status berubah menjadi **Ditutup**.

### Bagaimana jika lupa kata sandi?

Hubungi Administrator SIPEKA. Setelah memastikan identitas Anda, Administrator memberikan kata sandi sementara secara langsung. Masuk dengan kata sandi itu, lalu buat kata sandi baru pada halaman yang langsung terbuka. SIPEKA tidak mengirim kode pemulihan lewat email.

### Apakah Pelapor harus mahasiswa?

Tidak. Pelapor dapat berupa mahasiswa, dosen, tenaga kependidikan, atau warga kampus lain yang diizinkan menggunakan sistem.

## 12. Bantuan operasional

Jika laporan tidak muncul atau suatu tindakan tidak tersedia:

1. pastikan pengguna masuk dengan peran yang benar;
2. periksa filter status dan kata pencarian pada halaman Laporan;
3. periksa apakah akun masih aktif;
4. muat ulang halaman untuk mengambil data terbaru;
5. catat nomor laporan dan sampaikan kepada pengelola sistem jika masalah berlanjut.
