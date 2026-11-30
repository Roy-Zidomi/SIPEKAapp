# PRODUCT REQUIREMENTS DOCUMENT
## FixFlow Campus
**Sistem Manajemen Pemeliharaan Fasilitas Kampus**

Versi 1.0 | 20 September 2026

> **Catatan nama:** FixFlow Campus adalah nama kerja awal produk ini. Produk kemudian dinamai **SIPEKA Campus** dan diperluas dengan layanan pembelajaran kampus ([PRD Campus Learning Services](./PRD_CAMPUS_LEARNING_SERVICES.md)). Kebutuhan di dokumen ini tetap berlaku untuk SIPEKA Campus; perubahan setelahnya tercatat di [decisions.md](./decisions.md).

**Cakupan rilis:** MVP dan pengembangan Versi 1.
**Sasaran deployment:** Rp0 untuk demonstrasi pribadi nonkomersial dan uji terbatas yang memenuhi ketentuan penyedia.
**Dasar kebutuhan:** Proposal FixFlow Campus serta keputusan proyek mengenai teknisi internal, vendor eksternal, dan penugasan historis [P1].

Dokumen ini menjadi dasar penetapan perilaku sistem, pengembangan, dan pengujian. Angka batas aplikasi yang belum ditentukan dalam proposal ditandai sebagai usulan teknis. Kebijakan operasional yang memerlukan persetujuan kampus ditandai [NEEDS CLARIFICATION]. Rujukan layanan eksternal diperiksa pada 20 September 2026; batas paket dapat berubah.

**Keputusan dasar yang dipertahankan:** satu unit kampus; empat peran akun; satu penugasan utama aktif per laporan; vendor tidak wajib login; pekerjaan diperiksa sebelum ditutup; tidak ada AI/ML, pembayaran, atau pengadaan dalam scope.

## 1. Product Overview
### 1.1 Identitas dan arah produk
**Nama produk:** FixFlow Campus.
**Visi:** proses penanganan kerusakan fasilitas yang dapat diketahui perkembangannya, jelas penanggung jawabnya, dan dapat ditelusuri kembali.
**Misi:** menghubungkan pelaporan, pemeriksaan, penugasan, pencatatan pekerjaan, dan verifikasi dalam satu alur yang konsisten.

FixFlow Campus adalah aplikasi web untuk pemeliharaan korektif fasilitas kampus berdasarkan laporan pengguna. Sistem bukan sekadar tempat mengirim keluhan. Setiap laporan mempunyai penanggung jawab, perkembangan pekerjaan, dan hasil pemeriksaan yang mendasari penutupannya.

### 1.2 Masalah, solusi, dan nilai
Masalah yang ditangani adalah informasi laporan yang terpisah, ketidakjelasan siapa yang menangani, hilangnya konteks ketika teknisi berganti, serta perbedaan antara pekerjaan yang diklaim selesai dan hasil yang benar-benar diterima. Solusinya berupa satu identitas laporan, penugasan yang memiliki periode, catatan pekerjaan, dan keputusan verifikasi.

Manfaat yang diharapkan adalah berkurangnya kebutuhan menanyakan progres secara berulang, lebih mudahnya serah terima pekerjaan, serta tersedianya riwayat fasilitas. Manfaat ini perlu diuji; dokumen tidak mengklaim peningkatan efisiensi yang sudah terukur.

**Unique Value Proposition:** satu alur penanganan yang tetap utuh meskipun pelaksana berganti antara teknisi internal dan vendor, tanpa mewajibkan setiap personel vendor memiliki akun. Ini merupakan pembeda lingkup rancangan, bukan klaim bahwa produk sejenis belum pernah ada.

## 2. Problem Statement
Pelapor membutuhkan kepastian bahwa masalahnya diterima dan ditindaklanjuti. Koordinator membutuhkan daftar pekerjaan dan penanggung jawab yang jelas. Teknisi membutuhkan konteks kerusakan serta riwayat tindakan sebelumnya. Pengelola membutuhkan bukti bahwa pekerjaan yang ditutup telah diperiksa.

Dalam skenario masalah yang menjadi dasar proposal, laporan dapat tersebar melalui pesan atau pencatatan terpisah. Kondisi tersebut menyulitkan penyatuan lokasi, status, alasan penundaan, dan riwayat perbaikan. Pergantian orang memperbesar risiko hilangnya konteks apabila sistem hanya menyimpan nama teknisi terakhir.

Percakapan dan rekap tabel dapat membantu menerima informasi, tetapi aturan penugasan, hak akses, dan verifikasi masih perlu dijalankan secara konsisten. PRD ini tidak menyimpulkan bahwa suatu kampus tertentu belum mempunyai sistem. Kondisi lapangan, saluran yang sedang digunakan, dan integrasi yang diperlukan tetap harus divalidasi melalui wawancara [P1].

**Dampak yang ingin dikurangi:** laporan terlupakan, pengulangan pekerjaan, sulitnya menelusuri perubahan pelaksana, informasi progres yang tertinggal, dan penutupan laporan tanpa dasar pemeriksaan. Tidak ada statistik kejadian atau kerugian yang diasumsikan sebagai fakta.

## 3. Goals & Objectives

| Kelompok | Tujuan primer | Tujuan sekunder |
| --- | --- | --- |
| Product | Menuntaskan alur laporan sampai verifikasi; menyimpan histori internal dan eksternal. | Menyediakan indikator keterlambatan dan ringkasan operasional pada Versi 1. |
| User | Pelapor dapat melacak laporan; koordinator dapat menugaskan dan memverifikasi; teknisi dapat mencatat pekerjaan. | Pengelola dapat menelaah riwayat fasilitas dan distribusi pekerjaan. |
| Technical | Integritas transaksi, otorisasi per objek, lampiran privat, serta deployment demonstrasi tanpa layanan wajib berbayar. | Memudahkan pemindahan hosting dan penambahan modul tanpa menulis ulang aturan inti. |

**Ukuran keberhasilan awal:** seluruh skenario kritis penugasan, pergantian, akses ilegal, dan penutupan lulus; dua jalur penanganan dapat diselesaikan; tidak terdapat dua penugasan utama aktif pada laporan yang sama. Target uji kinerja adalah p95 API daftar/detail di bawah 3 detik pada 1.000 laporan dan 10 pengguna bersamaan, dengan cold start dan unggahan diukur terpisah. Ini target pengujian, bukan jaminan free tier.

Keberhasilan tidak diukur dari jumlah teknologi atau banyaknya akun. Target penerimaan pengguna mengikuti proposal: sedikitnya 80% percobaan tugas utama selesai tanpa bantuan, pada uji terbatas 6-10 calon pengguna jika akses tersedia [P1].

## 4. Target Users

| Kelompok | Kebutuhan dan masalah | Aktivitas dan tujuan |
| --- | --- | --- |
| Pelapor: mahasiswa, dosen, staf | Menyampaikan lokasi dan gejala tanpa harus mengetahui teknisi yang tepat; memperoleh progres. | Membuat laporan, melengkapi informasi, membaca riwayat yang diizinkan, dan mengajukan laporan terkait jika masalah berulang. |
| Koordinator fasilitas | Mengendalikan antrean, penanggung jawab, dan verifikasi; pembaruan vendor tidak selalu langsung tercatat. | Melakukan triage, memilih pelaksana, mengganti penugasan, mencatat pekerjaan vendor, dan memeriksa hasil. |
| Teknisi internal | Membutuhkan pekerjaan yang jelas dan konteks serah terima; tidak boleh mengubah penugasan milik orang lain. | Membaca tugas aktif, memulai/menunda pekerjaan, mencatat tindakan, dan mengajukan hasil. |
| Administrator | Menjaga akun dan data induk tetap valid tanpa mengambil alih keputusan operasional. | Mengelola akun, role utama, lokasi, fasilitas, teknisi, vendor, dan konfigurasi yang diizinkan. |
| Vendor dan personel eksternal | Pekerjaan dan identitasnya perlu tercatat meskipun tidak menggunakan aplikasi. | Memberikan informasi kepada koordinator; bukan pemegang role login pada MVP maupun Versi 1. |

**Batas populasi:** satu unit layanan yang berwenang atas lokasi uji. Nama unit, daftar ruangan, jumlah akun aktif, dan izin penggunaan data adalah [NEEDS CLARIFICATION]. Pengunjung anonim tidak dapat membaca laporan maupun lampirannya.

## 5. User Roles & Permissions

| Role | Deskripsi | Hak akses konkret |
| --- | --- | --- |
| REPORTER | Pemilik laporan. | Membuat dan membaca laporan sendiri; melengkapi permintaan informasi; menulis komentar umum pada laporan nonterminal; membatalkan sebelum penugasan. |
| COORDINATOR | Penanggung jawab operasional unit. | Membaca laporan unit; triage; penugasan dan pergantian; pencatatan vendor; mengembalikan atau menerima hasil; pembatalan sesuai status. |
| TECHNICIAN | Teknisi internal dengan akun aktif. | Membaca tugas aktif dan konteks serah terimanya; mengubah pekerjaan hanya selama penugasan aktif; membaca arsip kontribusi sendiri secara terbatas. |
| ADMIN | Pengelola sistem dan data induk. | Mengelola akun/role, master data, konfigurasi, dan log administratif; tidak otomatis boleh membaca isi seluruh ticket atau memverifikasi pekerjaan. |

Satu akun memiliki satu role utama pada versi awal. Role bukan status kepegawaian. Vendor adalah penyedia jasa; teknisi eksternal adalah personel yang dapat terhubung dengan vendor. Keduanya merupakan data pelaksana, bukan dua role tambahan.

**Pembatasan objek:** pelapor tidak memperoleh kontak vendor atau catatan internal. Teknisi aktif dapat membaca catatan yang diperlukan untuk serah terima, tetapi tidak data administratif akun. Setelah diganti, teknisi hanya memperoleh identitas dasar laporan dan catatan kontribusinya sendiri; pembaruan sesudah penugasannya berakhir tidak diberikan. Koordinator berwenang pada unit yang menjadi scope, bukan pada data lintas kampus yang belum didukung.

Administrator tidak boleh menjadikan dirinya koordinator melalui alur perubahan role biasa. Penggantian administrator terakhir ditolak. Penonaktifan teknisi dengan penugasan aktif juga ditolak sampai koordinator mengalihkan atau mengakhiri pekerjaannya. Perubahan role akun yang masih memegang tanggung jawab aktif mengikuti pembatasan yang sama.

Akses yang sama untuk membaca data tertentu bukan kewenangan yang tumpang tindih: server tetap memeriksa role, kepemilikan, penugasan, status, dan bidang data yang boleh dikirim. Perubahan peran tidak bersumber dari payload pengguna atau metadata yang dapat diedit sendiri [S08].

## 6. Core Features
Fitur MUST membentuk MVP yang dapat bekerja tanpa fitur SHOULD. Fitur SHOULD merupakan sasaran Versi 1 setelah alur inti lulus pengujian. ID fitur dipetakan ke requirement, aturan bisnis, dan kriteria penerimaan agar pengembangan tidak hanya berangkat dari daftar halaman.

### F-001 - Akun dan autentikasi [MUST]

**Tujuan; aktor:** Menjamin identitas serta izin sebelum proses bisnis. Semua akun; admin untuk penyediaan akun.

**Trigger; input:** Login, logout, perubahan kata sandi, atau aktivasi oleh admin. Input: Kredensial, identitas profil, role yang ditetapkan admin.

**Process; output:** Layanan autentikasi memverifikasi identitas; API membaca status akun dan role; sesi dibentuk atau diakhiri. Output: Sesi sah atau penolakan tanpa membocorkan keberadaan akun.

**Business rules; dependencies:** BR-001, BR-002, BR-019. Dependensi: Supabase Auth dan users/roles. Requirement: FR-001, FR-002.

**Error/exception:** Kredensial salah, akun nonaktif, layanan Auth gagal, profil belum siap.

**Acceptance criteria:** Akun nonaktif ditolak pada permintaan berikutnya; pelapor tidak dapat menaikkan role.

### F-002 - Data induk operasional [MUST]

**Tujuan; aktor:** Menyediakan referensi lokasi dan pelaksana yang valid. Admin; pengguna lain hanya membaca subset yang diizinkan.

**Trigger; input:** Penambahan, koreksi, atau penonaktifan data. Input: Gedung, ruang, fasilitas, kategori, teknisi, vendor.

**Process; output:** Validasi keunikan dan hubungan; catat perubahan; nonaktifkan tanpa memutus histori. Output: Referensi yang dapat dipakai saat laporan dan penugasan.

**Business rules; dependencies:** BR-003, BR-008, BR-015. Dependensi: F-001. Requirement: FR-003.

**Error/exception:** Kode ganda, afiliasi salah, entitas masih memegang pekerjaan aktif.

**Acceptance criteria:** Vendor nonaktif tidak dapat menerima penugasan baru, tetapi histori lama tetap ada.

### F-003 - Pelaporan kerusakan [MUST]

**Tujuan; aktor:** Menghasilkan satu catatan masalah yang dapat ditelusuri. Pelapor.

**Trigger; input:** Pengiriman laporan. Input: Lokasi, judul, uraian, fasilitas opsional, foto opsional, laporan terkait opsional.

**Process; output:** Validasi lokasi dan foto; ambil reporter dari sesi; simpan ticket serta histori pertama dalam transaksi. Output: Nomor unik, SUBMITTED, waktu penerimaan server.

**Business rules; dependencies:** BR-003, BR-004, BR-017. Dependensi: F-001, F-002; F-010 bila memakai foto. Requirement: FR-004.

**Error/exception:** Lokasi tidak valid, kunci percobaan ulang berbeda isi, lampiran tidak sah.

**Acceptance criteria:** Percobaan ulang dengan kunci yang sama tidak membuat ticket kedua.

### F-004 - Pemeriksaan dan kelengkapan laporan [MUST]

**Tujuan; aktor:** Memastikan laporan dapat dikerjakan dan prioritasnya jelas. Koordinator dan pelapor untuk pelengkapan.

**Trigger; input:** Pemeriksaan SUBMITTED atau jawaban atas permintaan informasi. Input: Keputusan, alasan, kategori, prioritas, koreksi lokasi, informasi tambahan.

**Process; output:** Minta informasi, terima untuk ditangani, atau tolak dengan alasan; pelengkapan mengembalikan ke SUBMITTED. Output: TRIAGED, NEED_INFORMATION, atau REJECTED beserta histori.

**Business rules; dependencies:** BR-005, BR-006, BR-007. Dependensi: F-003. Requirement: FR-005, FR-006.

**Error/exception:** Keputusan tidak sesuai status; alasan kurang; versi data usang.

**Acceptance criteria:** Lokasi yang salah dapat dikoreksi dan dicatat, bukan otomatis ditolak sebagai spam.

### F-005 - Penugasan hybrid dan pergantian [MUST]

**Tujuan; aktor:** Menjaga penanggung jawab tetap jelas walaupun orang berubah. Koordinator.

**Trigger; input:** Penugasan pertama, pengalihan internal-eksternal, atau pergantian personel. Input: Jenis pelaksana, teknisi/vendor, alasan, versi ticket.

**Process; output:** Kunci ticket; validasi pelaksana aktif; akhiri penugasan sebelumnya; buat penugasan baru. Output: Satu penugasan ACTIVE, status ASSIGNED, rantai penugasan historis.

**Business rules; dependencies:** BR-008 sampai BR-011. Dependensi: F-002, F-004. Requirement: FR-007, FR-008, FR-009.

**Error/exception:** Dua pembaruan bersamaan; teknisi nonaktif; vendor tidak cocok dengan personel.

**Acceptance criteria:** Penugasan lama tidak terhapus dan tenggat tidak dimulai ulang.

### F-006 - Pekerjaan dan penundaan [MUST]

**Tujuan; aktor:** Mencatat pemeriksaan, tindakan, serta penyebab keterlambatan. Teknisi aktif untuk internal; koordinator untuk eksternal.

**Trigger; input:** Mulai, catat progres, tunggu, atau lanjutkan pekerjaan. Input: Assignment, uraian, waktu kejadian, alasan tunggu, foto opsional.

**Process; output:** Periksa hak dan status; simpan pelaksana terpisah dari pencatat; ubah status melalui aksi yang sah. Output: Work log dan status IN_PROGRESS atau WAITING.

**Business rules; dependencies:** BR-007, BR-011, BR-012. Dependensi: F-005; F-010 opsional. Requirement: FR-010, FR-011.

**Error/exception:** Assignment telah berakhir; waktu tidak masuk akal; alasan menunggu kosong.

**Acceptance criteria:** Teknisi yang diganti tidak dapat menambah pekerjaan baru.

### F-007 - Pengajuan hasil pekerjaan [MUST]

**Tujuan; aktor:** Menyimpan hasil sebagai usulan yang masih perlu diperiksa. Teknisi aktif atau koordinator pencatat vendor.

**Trigger; input:** Perbaikan dinyatakan selesai oleh pelaksana. Input: Penyebab jika diketahui, tindakan, hasil uji fungsi, bukti atau alasan tidak ada foto.

**Process; output:** Buat resolusi baru terkait penugasan; pertahankan resolusi terdahulu; ubah ke RESOLVED. Output: Resolusi PENDING dan ticket menunggu keputusan.

**Business rules; dependencies:** BR-013, BR-017. Dependensi: F-006. Requirement: FR-012.

**Error/exception:** Hasil uji kosong; masih WAITING; terdapat hasil yang belum diverifikasi.

**Acceptance criteria:** RESOLVED tidak menghasilkan CLOSED atau penutupan otomatis.

### F-008 - Verifikasi dan penutupan [MUST]

**Tujuan; aktor:** Memastikan penyelesaian mempunyai dasar pemeriksaan. Koordinator.

**Trigger; input:** Menilai resolusi PENDING. Input: Terima/kembalikan, catatan pemeriksaan, waktu pemeriksaan.

**Process; output:** Simpan satu keputusan per resolusi; terima menutup ticket dan assignment; kembalikan membuka pengerjaan lagi. Output: CLOSED atau IN_PROGRESS beserta verifikasi dan histori.

**Business rules; dependencies:** BR-013, BR-014. Dependensi: F-007. Requirement: FR-013.

**Error/exception:** Resolusi sudah diputuskan; versi berubah; pemeriksaan belum dijelaskan.

**Acceptance criteria:** Tidak ada CLOSED tanpa keputusan ACCEPTED yang sesuai.

### F-009 - Penelusuran, komentar, dan timeline [MUST]

**Tujuan; aktor:** Menyediakan progres dan konteks tanpa bergantung pada pesan luar. Pelapor, teknisi, koordinator sesuai izin.

**Trigger; input:** Membaca daftar/detail atau menambahkan tanggapan. Input: Kata pencarian, filter status dasar, halaman, komentar, tingkat visibilitas.

**Process; output:** Batasi query berdasarkan izin sebelum pagination; filter data privat; simpan komentar append-only. Output: Daftar terurut, detail, komentar, dan riwayat yang diizinkan.

**Business rules; dependencies:** BR-001, BR-016, BR-020. Dependensi: F-003 sampai F-008. Requirement: FR-015, FR-016, FR-018.

**Error/exception:** ID milik pengguna lain; batas halaman; komentar pada ticket terminal.

**Acceptance criteria:** Penggantian ID tidak membuka data pelapor lain; timeline penugasan tetap lengkap.

### F-010 - Lampiran privat [MUST]

**Tujuan; aktor:** Menyimpan bukti tanpa membuka akses publik atau membebani request aplikasi. Pengguna yang berhak pada catatan induk.

**Trigger; input:** Meminta izin unggah, menyelesaikan unggahan, mengaitkan, atau membaca foto. Input: Jenis/ukuran berkas, tujuan lampiran, identitas catatan induk.

**Process; output:** Buat intent; unggah langsung ke bucket privat; periksa berkas; kaitkan setelah valid; beri akses baca sementara. Output: Metadata lampiran LINKED atau penolakan.

**Business rules; dependencies:** BR-018, BR-020. Dependensi: F-001, Supabase Storage. Requirement: FR-017.

**Error/exception:** Kuota habis; jenis isi salah; intent kedaluwarsa; pemilik lampiran tidak cocok.

**Acceptance criteria:** Foto tidak sah tidak dapat menjadi bukti yang bisa dibaca; ticket tanpa foto tetap dapat dibuat.

### F-011 - Pembatalan terkendali [MUST]

**Tujuan; aktor:** Mengakhiri laporan yang tidak perlu dilanjutkan tanpa menghapusnya. Pelapor sebelum penugasan; koordinator sesuai status.

**Trigger; input:** Permintaan pembatalan beralasan. Input: Ticket, alasan, versi.

**Process; output:** Periksa tahap dan kewenangan; akhiri assignment aktif bila ada; simpan perubahan atomik. Output: CANCELLED dan histori; bukan CLOSED.

**Business rules; dependencies:** BR-007, BR-014, BR-017. Dependensi: F-003, F-005. Requirement: FR-014.

**Error/exception:** Pelapor mencoba membatalkan sesudah ditugaskan; ticket sedang RESOLVED atau terminal.

**Acceptance criteria:** Pembatalan tidak dihitung sebagai keberhasilan perbaikan.

### F-012 - Notifikasi dalam aplikasi [SHOULD]

**Tujuan; aktor:** Memberi tahu perubahan yang perlu diperhatikan tanpa biaya kanal pesan. Penerima yang masih berhak.

**Trigger; input:** Event bisnis yang sudah berhasil disimpan. Input: Jenis event, penerima, ticket, ringkasan aman.

**Process; output:** Buat notifikasi dalam transaksi event; baca saat diminta; tandai terbaca. Output: Daftar notifikasi per akun.

**Business rules; dependencies:** BR-001, BR-021. Dependensi: Fitur inti dan tabel notifications. Requirement: FR-019.

**Error/exception:** Penerima nonaktif; percobaan ulang; transaksi notifikasi gagal.

**Acceptance criteria:** Satu event tidak menimbulkan notifikasi ganda bagi penerima yang sama.

### F-013 - Ringkasan operasional dan riwayat fasilitas [SHOULD]

**Tujuan; aktor:** Membantu pengawasan berdasarkan data yang sudah terkumpul. Koordinator; ringkasan sendiri untuk pelapor/teknisi.

**Trigger; input:** Permintaan ringkasan periode atau fasilitas. Input: Periode, lokasi, status, fasilitas.

**Process; output:** Agregasi data berizin; pisahkan penutupan, penolakan, dan pembatalan. Output: Jumlah antrean, pekerjaan aktif, dan riwayat fasilitas.

**Business rules; dependencies:** BR-016, BR-022. Dependensi: Fitur inti; FR-021 hanya untuk indikator keterlambatan. Requirement: FR-020.

**Error/exception:** Rentang terlalu luas; tidak ada data; nilai durasi tidak lengkap.

**Acceptance criteria:** Total agregat dapat dicocokkan dengan data sumber dan filter yang sama.

### F-014 - Target waktu dan indikator terlambat [SHOULD]

**Tujuan; aktor:** Membuat target penanganan dapat dipantau tanpa scheduler intensif. Admin mengelola aturan; koordinator memilih dan merevisi target.

**Trigger; input:** Triage atau perubahan target yang diberi alasan. Input: Aturan prioritas berversi, jam target, due_at, alasan revisi.

**Process; output:** Salin nilai target ke ticket; hitung keterlambatan saat pembacaan; tidak menghentikan waktu saat WAITING. Output: Snapshot target dan indikator overdue.

**Business rules; dependencies:** BR-010, BR-023. Dependensi: F-004, F-009. Requirement: FR-021.

**Error/exception:** Aturan belum disepakati; input waktu tidak valid; perubahan tanpa alasan.

**Acceptance criteria:** Pergantian teknisi atau perubahan rule global tidak menggeser tenggat lama secara diam-diam.

### F-015 - Rujukan laporan duplikat [SHOULD]

**Tujuan; aktor:** Menghindari penanganan terpisah untuk masalah yang sama. Koordinator.

**Trigger; input:** Duplikat teridentifikasi saat triage. Input: ID laporan utama dan alasan kesamaan.

**Process; output:** Validasi rujukan; tolak laporan duplikat dengan alasan khusus; pertahankan catatan asli. Output: REJECTED dengan duplicate_of_ticket_id.

**Business rules; dependencies:** BR-024. Dependensi: F-004. Requirement: FR-022.

**Error/exception:** Rujukan diri sendiri; rantai melingkar; target tidak dapat diproses.

**Acceptance criteria:** Rujukan tidak memberikan akses detail laporan utama kepada pelapor yang tidak berhak.

## 7. Feature Prioritization

| Priority | Feature | Alasan |
| --- | --- | --- |
| MUST HAVE | F-001 sampai F-011 | Mendukung siklus lengkap, keamanan data, dan histori, termasuk penanganan vendor tanpa login. |
| SHOULD HAVE | F-012 sampai F-015 | Notifikasi, ringkasan, target waktu, dan rujukan duplikat meningkatkan pemantauan; proses inti tetap berjalan tanpanya. |
| COULD HAVE | QR fasilitas, ekspor CSV, permohonan buka kembali | Berguna setelah kebutuhan lapangan dan kapasitas pengembangan terbukti. |
| WON'T HAVE pada rilis ini | AI/ML, IoT, pembayaran, tender, stok suku cadang, portal vendor, banyak tim aktif, multi-kampus | Tidak dibutuhkan untuk membuktikan alur utama; menambah biaya atau cakupan berlebihan. |

Prioritas produk tidak menurunkan kewajiban keamanan: otorisasi, validasi, transaksi, audit inti, pengujian kritis, dan keberhasilan deployment tetap menjadi syarat MVP. Tidak ada kebutuhan MUST yang mensyaratkan tabel notifications, sla_rules, atau mekanisme duplikat aktif.

## 8. Functional Requirements
Seluruh requirement berikut adalah kontrak perilaku yang harus diuji. FR-001 sampai FR-018 termasuk MVP. FR-019 sampai FR-022 termasuk Versi 1. Setiap operasi bisnis yang mengubah ticket menggunakan versi data dan kunci idempotensi sebagaimana BR-017; field tersebut tidak diulang sebagai satu-satunya isi setiap requirement.

### FR-001 - Login, sesi, kata sandi, dan logout

**Actor:** Semua akun.

**Trigger:** Pengguna masuk, mengganti kata sandi awal, memperbarui sesi, atau keluar.

**Precondition:** Akun Auth tersedia dan profil aplikasi siap.

**Input:** Email, kata sandi; kata sandi baru untuk penggantian.

**Process:** Verifikasi melalui Auth; baca role dan is_active dari server; tolak operasi domain saat wajib ganti kata sandi; logout mengakhiri sesi browser dan mencabut refresh token melalui penyedia.

**Output:** Identitas dan sesi sah atau pesan kegagalan umum.

**Postcondition:** Operasi berikutnya memakai identitas terverifikasi; cookie dihapus saat logout.

**Exception:** Kredensial salah, sesi kedaluwarsa, provider tidak tersedia; kegagalan logout jarak jauh dilaporkan tanpa menyimpan cookie lokal.

**Acceptance criteria:** Login empat role berhasil; kredensial salah tidak membuka data; setelah logout browser tidak dapat membaca ticket.

### FR-002 - Penyediaan dan pengendalian akun

**Actor:** Admin; pengguna untuk penggantian kata sandi sendiri.

**Trigger:** Admin membuat, memulihkan, menonaktifkan, atau mengganti role akun.

**Precondition:** Admin aktif; target tidak memegang tugas yang menghalangi penonaktifan.

**Input:** Nama, email, role, status; alasan untuk perubahan akses atau pemulihan.

**Process:** Buat identitas Auth dan profil melalui langkah yang dapat dicoba ulang; akun belum lengkap tetap diblokir; catat audit. Akun demo memakai kredensial awal individual dan wajib diganti.

**Output:** Akun siap dipakai atau hasil provisioning gagal yang dapat dipulihkan.

**Postcondition:** Tidak ada akun tanpa role sah yang dapat mengakses domain; histori target tetap ada.

**Exception:** Email ganda, admin terakhir, perubahan role sendiri, teknisi masih mempunyai assignment aktif.

**Acceptance criteria:** Manipulasi role oleh pengguna ditolak; kegagalan profil sesudah pembuatan Auth tidak memberikan akses sementara.

### FR-003 - Pengelolaan data induk

**Actor:** Admin; pengguna lain untuk pembacaan terbatas.

**Trigger:** Tambah, koreksi, daftar, atau nonaktifkan data.

**Precondition:** Akun admin untuk perubahan; FK tujuan valid.

**Input:** Gedung, ruang, fasilitas, kategori, vendor, teknisi, konfigurasi unit.

**Process:** Validasi kode unik, relasi lokasi, tipe teknisi dan afiliasi; cegah perubahan referensi historis; catat audit.

**Output:** Master data aktif dan referensi historis yang tetap dapat dibaca.

**Postcondition:** Referensi nonaktif tidak muncul sebagai pilihan baru, tetapi bukan terhapus.

**Exception:** Duplikat; vendor tidak cocok; perubahan afiliasi/ruang yang akan menafsirkan ulang histori.

**Acceptance criteria:** Teknisi internal harus terkait akun TECHNICIAN; vendor/personel tidak aktif ditolak untuk tugas baru.

### FR-004 - Pengiriman laporan baru

**Actor:** Pelapor.

**Trigger:** Mengirim uraian kerusakan.

**Precondition:** Akun aktif, lokasi aktif, lampiran opsional telah VALIDATED.

**Input:** room_id, facility_id opsional, judul, uraian, indikasi mendesak, attachment_ids, related_ticket_id opsional.

**Process:** Ambil reporter dari sesi; periksa lokasi/fasilitas; kaitkan lampiran miliknya; buat nomor unik, SUBMITTED, dan histori dalam transaksi.

**Output:** 201 dengan identitas, status, waktu server, dan version.

**Postcondition:** Ticket dapat dibaca pemilik; tidak ada attachment terikat ke dua catatan.

**Exception:** Lokasi tidak valid; file belum sah; ID terkait tidak berizin; pengiriman ulang berbeda isi.

**Acceptance criteria:** Tanpa foto atau kode aset laporan tetap diterima bila lokasi dan deskripsi memadai; key sama menghasilkan ticket yang sama.

### FR-005 - Permintaan dan pelengkapan informasi

**Actor:** Koordinator meminta; pelapor pemilik melengkapi.

**Trigger:** Uraian belum cukup atau pelapor menjawab permintaan.

**Precondition:** SUBMITTED untuk permintaan; NEED_INFORMATION untuk jawaban.

**Input:** Pertanyaan koordinator, jawaban, koreksi informasi, lampiran opsional.

**Process:** Simpan permintaan/jawaban dan perubahan yang relevan; ubah ke NEED_INFORMATION atau kembali SUBMITTED.

**Output:** Informasi yang lebih lengkap dan histori status.

**Postcondition:** Laporan diperiksa ulang sebelum assignment; nilai lama dapat ditelusuri dari audit perubahan.

**Exception:** Bukan pemilik; jawaban kosong; status sudah berubah.

**Acceptance criteria:** Pelapor lain tidak dapat menjawab; pengiriman jawaban tidak langsung menjadikan laporan ASSIGNED.

### FR-006 - Triage dan klasifikasi

**Actor:** Koordinator.

**Trigger:** Menetapkan tindak lanjut laporan masuk.

**Precondition:** Ticket SUBMITTED dan versi masih sesuai.

**Input:** Keputusan ACCEPT atau REJECT, kategori, prioritas, koreksi lokasi/fasilitas, alasan.

**Process:** Validasi kelengkapan; ACCEPT menghasilkan TRIAGED dan first_triaged_at sekali; REJECT memerlukan alasan dan tidak membuat assignment.

**Output:** Keputusan dan histori; target waktu hanya bila FR-021 diaktifkan.

**Postcondition:** Laporan valid siap ditugaskan atau menjadi REJECTED.

**Exception:** Kategori/prioritas kosong pada ACCEPT; alasan kosong; lokasi fasilitas tidak sesuai.

**Acceptance criteria:** Indikasi mendesak dari pelapor tidak otomatis menetapkan prioritas final.

### FR-007 - Penugasan internal pertama

**Actor:** Koordinator.

**Trigger:** Menentukan teknisi internal.

**Precondition:** Ticket TRIAGED; belum ada assignment aktif; teknisi dan akun aktif.

**Input:** internal_technician_id, alasan/catatan penugasan, expected_version.

**Process:** Kunci baris ticket; pastikan tipe INTERNAL dan role akun; buat assignment dan status ASSIGNED secara atomik.

**Output:** Assignment ACTIVE dan histori.

**Postcondition:** Hanya satu penugasan utama aktif.

**Exception:** Teknisi nonaktif; role salah; konflik versi atau penugasan bersamaan.

**Acceptance criteria:** Dua request bersamaan tidak menghasilkan dua assignment ACTIVE.

### FR-008 - Penugasan eksternal pertama

**Actor:** Koordinator.

**Trigger:** Memilih penyedia jasa eksternal.

**Precondition:** Ticket TRIAGED, vendor aktif, tidak ada assignment aktif.

**Input:** vendor_id, external_technician_id opsional, catatan, expected_version.

**Process:** Periksa afiliasi personel bila ada; buat assignment EXTERNAL dengan identitas vendor tersimpan; ubah ASSIGNED.

**Output:** Penanggung jawab penyedia jasa tanpa kebutuhan akun vendor.

**Postcondition:** Koordinator dapat mencatat pekerjaan atas penugasan tersebut.

**Exception:** Vendor nonaktif; personel berasal dari vendor lain; campuran kolom internal dan eksternal.

**Acceptance criteria:** Vendor dapat ditugaskan ketika nama personelnya belum diketahui; data internal harus kosong.

### FR-009 - Pergantian pelaksana dan penetapan personel

**Actor:** Koordinator.

**Trigger:** Teknisi berhalangan, perlu vendor, atau personel vendor berubah.

**Precondition:** Ticket ASSIGNED, IN_PROGRESS, atau WAITING; assignment lama aktif.

**Input:** Assignment tujuan, alasan, previous_assignment_id, expected_version.

**Process:** Akhiri assignment lama sebagai REASSIGNED; buat yang baru; kembalikan ASSIGNED dalam satu transaksi. Identitas personel yang baru diketahui boleh dilengkapi pada assignment tanpa pekerjaan; sesudah ada pekerjaan gunakan assignment baru.

**Output:** Rantai histori, penanggung jawab baru, versi meningkat.

**Postcondition:** Nomor, submitted_at, first_started_at, dan target lama tetap.

**Exception:** Status RESOLVED/terminal; versi usang; afiliasi salah; alasan kosong.

**Acceptance criteria:** Teknisi lama langsung kehilangan izin menulis; pembaruan personel tidak mengatribusikan ulang pekerjaan lama.

### FR-010 - Mulai, tunggu, dan lanjutkan pekerjaan

**Actor:** Teknisi aktif untuk INTERNAL; koordinator untuk EXTERNAL.

**Trigger:** Aksi START, WAIT, atau RESUME.

**Precondition:** Status sumber dan jenis pelaksana sesuai matriks transisi.

**Input:** Aksi, assignment_id, reason_code dan catatan bila WAIT, occurred_at.

**Process:** Periksa penugasan; catat work log ringkas dan histori status; simpan first_started_at hanya pada START pertama.

**Output:** IN_PROGRESS atau WAITING.

**Postcondition:** Alasan tunggu terhubung dengan pekerjaan; waktu target tidak otomatis berhenti.

**Exception:** Teknisi lama; WAIT tanpa alasan; waktu kejadian berada di masa depan.

**Acceptance criteria:** WAITING bukan status selesai; RESUME tidak mengatur ulang waktu pelaporan.

### FR-011 - Pencatatan pekerjaan

**Actor:** Teknisi aktif atau koordinator pencatat pekerjaan eksternal.

**Trigger:** Menambahkan pemeriksaan, tindakan, atau keterangan kendala.

**Precondition:** Assignment aktif; ticket ASSIGNED, IN_PROGRESS, atau WAITING.

**Input:** Jenis catatan, uraian, occurred_at, foto opsional, visibilitas.

**Process:** Simpan recorded_by dari sesi dan recorded_at server; snapshot pelaksana dari assignment; koreksi melalui catatan tambahan, bukan overwrite.

**Output:** Work log yang dapat ditelusuri.

**Postcondition:** Pencatat vendor tetap koordinator, bukan disamarkan menjadi teknisi.

**Exception:** Lampiran tidak sah; assignment berakhir; waktu di luar periode penugasan tanpa koreksi beralasan.

**Acceptance criteria:** Catatan menunjukkan pelaksana dan pencatat berbeda untuk pekerjaan vendor; reporter tidak melihat catatan INTERNAL.

### FR-012 - Pengajuan resolusi

**Actor:** Teknisi aktif untuk internal atau koordinator untuk eksternal.

**Trigger:** Mengajukan hasil perbaikan.

**Precondition:** Ticket IN_PROGRESS dan tidak ada resolusi PENDING.

**Input:** Temuan, tindakan, hasil uji fungsi, bukti atau alasan tidak ada foto.

**Process:** Buat resolusi immutable pada assignment aktif; status hasil PENDING; ubah ticket ke RESOLVED.

**Output:** Hasil siap diperiksa dan histori.

**Postcondition:** Assignment tetap ACTIVE selama menunggu pemeriksaan.

**Exception:** Belum memulai; masih WAITING; hasil uji kosong; resolusi ganda.

**Acceptance criteria:** Hasil yang sebelumnya RETURNED tidak diubah; pengajuan berikutnya mendapatkan ID resolusi baru.

### FR-013 - Pemeriksaan resolusi

**Actor:** Koordinator.

**Trigger:** Menerima atau mengembalikan hasil.

**Precondition:** Ticket RESOLVED; resolusi terbaru PENDING terkait assignment aktif.

**Input:** resolution_id, decision ACCEPTED/RETURNED, hasil pemeriksaan, verified_at.

**Process:** Simpan verifikasi unik. ACCEPTED menutup ticket dan assignment; RETURNED mengembalikan IN_PROGRESS. Seluruh perubahan dan audit satu transaksi.

**Output:** Keputusan dan CLOSED atau IN_PROGRESS.

**Postcondition:** Tidak ada resolusi diputuskan dua kali; riwayat hasil lama utuh.

**Exception:** Keputusan ganda; waktu pemeriksaan tidak valid; database gagal di tengah proses.

**Acceptance criteria:** Kegagalan transaksi tidak meninggalkan CLOSED tanpa verifikasi atau assignment aktif pada ticket CLOSED.

### FR-014 - Pembatalan laporan

**Actor:** Pelapor pemilik atau koordinator.

**Trigger:** Membatalkan kebutuhan penanganan.

**Precondition:** Pelapor: SUBMITTED, NEED_INFORMATION, TRIAGED. Koordinator: status tersebut serta ASSIGNED, IN_PROGRESS, WAITING.

**Input:** Alasan, expected_version.

**Process:** Validasi kewenangan; akhiri assignment aktif sebagai CANCELLED bila ada; ubah ticket dan catat histori.

**Output:** Ticket CANCELLED.

**Postcondition:** Catatan lama tetap ada; tidak menambah jumlah perbaikan selesai.

**Exception:** RESOLVED atau status terminal; pelapor mencoba membatalkan pekerjaan yang sudah ditugaskan.

**Acceptance criteria:** Tidak tersedia penghapusan ticket sebagai pengganti pembatalan.

### FR-015 - Daftar, pencarian, detail, dan akses arsip

**Actor:** Pelapor, teknisi, koordinator.

**Trigger:** Meminta daftar atau detail laporan.

**Precondition:** Sesi sah dan hubungan akses sesuai BR-001.

**Input:** q, status, page, page_size; filter lokasi/prioritas/pelaksana/periode pada Versi 1.

**Process:** Terapkan pembatasan objek sebelum pencarian, pagination, dan total; kirim hanya field yang boleh dilihat; gunakan urutan stabil.

**Output:** Daftar dan metadata pagination atau detail yang tersaring.

**Postcondition:** Tidak ada kebocoran dari total, cuplikan, atau lampiran.

**Exception:** Objek di luar izin: 404; filter tidak sah: 422.

**Acceptance criteria:** page_size default 20, maksimum 50 sebagai usulan teknis; hasil kosong mengembalikan daftar kosong, bukan error.

### FR-016 - Komentar dan tanggapan

**Actor:** Pelapor pemilik, koordinator, teknisi aktif.

**Trigger:** Menambah komentar pada ticket nonterminal.

**Precondition:** Memiliki akses; komentar umum bagi pelapor, umum/internal bagi petugas berizin.

**Input:** Teks dan visibility.

**Process:** Validasi teks; simpan penulis/waktu; tampilkan sebagai teks, bukan HTML aktif.

**Output:** Komentar append-only.

**Postcondition:** Komentar tidak mengubah status atau menggantikan resolusi/verifikasi.

**Exception:** Status terminal; upaya membuat catatan INTERNAL oleh pelapor; teks berlebih.

**Acceptance criteria:** Komentar internal tidak keluar melalui detail, timeline, notifikasi, atau URL lampiran reporter.

### FR-017 - Siklus lampiran privat

**Actor:** Pengguna dengan hak pada catatan tujuan.

**Trigger:** Meminta intent, konfirmasi unggah, mengaitkan, membaca, atau membatalkan unggahan.

**Precondition:** Akun aktif; kuota tersedia; tujuan dan kepemilikan valid.

**Input:** Tujuan REPORT/WORK_LOG/RESOLUTION; mime/ukuran; attachment_id; ID induk ketika ditautkan.

**Process:** Reservasi kapasitas; unggah langsung; validasi ukuran, signature, dan decode gambar; kaitkan atomik dengan catatan; beri URL baca singkat hanya untuk LINKED berizin.

**Output:** PENDING, VALIDATED, LINKED, REJECTED, atau EXPIRED.

**Postcondition:** Berkas tidak menjadi bukti sebelum valid dan terkait; kegagalan file tidak menghapus ticket.

**Exception:** Ukuran/jenis ditolak; kuota; URL kedaluwarsa; objek tidak ditemukan; izin berubah sebelum pengaitan.

**Acceptance criteria:** Unggah milik akun A tidak dapat dikaitkan oleh B; pengaitan ulang ditolak; data publik tidak memakai bucket publik.

### FR-018 - Histori status, pekerjaan, dan audit

**Actor:** Sistem; pembaca sesuai scope.

**Trigger:** Tindakan bisnis atau administratif diselesaikan.

**Precondition:** Identitas pelaku dan konteks perubahan tersedia.

**Input:** Event, objek, nilai relevan sebelum/sesudah, alasan, waktu server, request_id.

**Process:** Simpan histori/audit bersama perubahan domain; batasi pembacaan; tidak menyediakan endpoint edit atau hapus histori.

**Output:** Timeline operasional dan audit administratif.

**Postcondition:** Perubahan kritis tanpa histori tidak dinyatakan berhasil.

**Exception:** Gagal menulis audit wajib: rollback transaksi; data sensitif dikeluarkan dari payload log.

**Acceptance criteria:** Pergantian dan verifikasi dapat direkonstruksi; token dan kata sandi tidak ada dalam audit.

### FR-019 - Notifikasi dalam aplikasi [Versi 1]

**Actor:** Sistem dan penerima.

**Trigger:** Event penting atau permintaan daftar/penandaan terbaca.

**Precondition:** Modul diaktifkan; penerima aktif dan memiliki hubungan akses.

**Input:** event_id, recipient_id, jenis, ticket_id; read action.

**Process:** Buat satu notifikasi per penerima/event; deduplikasi; baca sesuai akun; update read_at idempotent.

**Output:** Notifikasi aman dan status terbaca.

**Postcondition:** Kegagalan penulisan notifikasi dalam event wajib membatalkan transaksi terkait ketika modul aktif.

**Exception:** Penerima tidak berhak; retry event; notification_id milik akun lain.

**Acceptance criteria:** Tanpa modul ini MVP tetap berjalan melalui daftar dan timeline; tidak ada kebutuhan email/WhatsApp.

### FR-020 - Ringkasan dan arsip fasilitas [Versi 1]

**Actor:** Koordinator; pelapor/teknisi untuk ringkasan sendiri.

**Trigger:** Meminta agregat atau sejarah suatu fasilitas.

**Precondition:** Data berizin; filter periode valid.

**Input:** Tanggal awal/akhir, lokasi, facility_id.

**Process:** Hitung status operasional, assignment aktif, dan laporan tertutup; arsip fasilitas hanya untuk koordinator.

**Output:** Ringkasan dan daftar historis dengan definisi metrik.

**Postcondition:** Nilai konsisten dengan query sumber; jumlah perbaikan tidak mencakup penolakan/pembatalan.

**Exception:** Tidak ada data menghasilkan nol; durasi tidak terdefinisi menghasilkan null, bukan nol.

**Acceptance criteria:** Contoh dataset dapat menghasilkan hitungan yang cocok dengan perhitungan manual.

### FR-021 - Konfigurasi dan penerapan target [Versi 1]

**Actor:** Admin untuk aturan; koordinator untuk penetapan/revisi ticket.

**Trigger:** Triage, revisi target, atau pembacaan keterlambatan.

**Precondition:** Jam dan definisi target telah dipilih sebagai konfigurasi uji atau disetujui unit.

**Input:** Rule per prioritas, versi aturan, jam kalender, alasan revisi, expected_version.

**Process:** Snapshot response/resolution hours ke ticket; due_at dari submitted_at; perubahan rule tidak menulis ulang ticket lama; overdue dihitung saat baca.

**Output:** Target terarsip dan indikator terlambat.

**Postcondition:** WAITING dan reassignment tidak menghentikan atau mengulang jam.

**Exception:** Rule kosong: target tidak diada-adakan; revisi tanpa alasan ditolak.

**Acceptance criteria:** MVP tanpa rule tetap dapat ditutup; tidak diperlukan cron tiap menit untuk menentukan overdue.

### FR-022 - Penandaan duplikat [Versi 1]

**Actor:** Koordinator.

**Trigger:** Mengidentifikasi laporan yang merujuk masalah yang sama.

**Precondition:** Ticket sumber SUBMITTED; target utama ada dan tidak terminal.

**Input:** duplicate_of_ticket_id dan alasan.

**Process:** Cegah rujukan diri, rantai melingkar, dan target duplikat berantai; simpan relasi; REJECTED dengan reason DUPLICATE.

**Output:** Laporan sumber tetap dapat dilihat pemiliknya.

**Postcondition:** Tidak ada penggabungan otomatis data atau perluasan izin reporter.

**Exception:** Target tidak sah atau berubah terminal; referensi tidak memadai.

**Acceptance criteria:** Reporter diberi keterangan penanganan terkoordinasi tanpa dapat membaca identitas pelapor atau detail privat target.

## 9. Business Rules
Aturan berikut merupakan keputusan rancangan produk, bukan klaim mengenai prosedur kampus tertentu. Implementasi wajib memeriksa aturan di server. Constraint basis data digunakan sebagai pertahanan tambahan, bukan pengganti otorisasi [S08, S10].

### BR-001 - Akses minimum per objek

**Rule:** Hanya peran dan relasi yang sah boleh membaca atau mengubah objek.

**Condition:** Setiap request, termasuk file dan agregat.

**System behavior:** Periksa akun, role, pemilik atau assignment, status, serta visibilitas sebelum mengirim data.

**Exception:** Admin aplikasi tidak otomatis mendapat izin isi seluruh laporan.

### BR-002 - Satu peran utama dan akun siap

**Rule:** Satu akun mempunyai satu role utama; profil tidak lengkap atau nonaktif tidak boleh mengakses domain.

**Condition:** Login, request bisnis, atau perubahan role.

**System behavior:** Ambil role dari tabel server; larang perubahan role sendiri dan nonaktifkan akses saat is_active=false.

**Exception:** Bootstrap administrator pertama hanya melalui prosedur deployment terkontrol.

### BR-003 - Lokasi wajib, aset opsional

**Rule:** Laporan memerlukan lokasi terdaftar dan uraian, tetapi kode aset boleh belum diketahui.

**Condition:** Pembuatan, pelengkapan, dan triage.

**System behavior:** Pastikan facility_id bila terisi berada di room_id; simpan snapshot nama lokasi pada ticket.

**Exception:** Area umum diwakili lokasi administratif pada master rooms, bukan data lokasi bebas tanpa pengelola.

### BR-004 - Laporan bukan kanal darurat

**Rule:** Bukti foto tidak wajib dan sistem tidak menjanjikan respons darurat.

**Condition:** Indikasi kondisi mendesak atau berbahaya.

**System behavior:** Sediakan informasi kanal resmi yang telah dikonfigurasi; prioritas ditentukan petugas; jangan mengarahkan pengguna mendekati bahaya.

**Exception:** Nomor kanal darurat [NEEDS CLARIFICATION]; tidak diisi nomor rekaan.

### BR-005 - Keputusan triage dapat dipertanggungjawabkan

**Rule:** Penerimaan membutuhkan kategori dan prioritas; penolakan dan permintaan informasi membutuhkan alasan.

**Condition:** Ticket SUBMITTED.

**System behavior:** Simpan pelaku, waktu, keputusan, dan koreksi; salah lokasi dapat diperbaiki.

**Exception:** Penandaan duplikat memerlukan FR-022 dan target sah.

### BR-006 - Pelengkapan bukan persetujuan

**Rule:** Jawaban pelapor tidak langsung memberikan izin penanganan.

**Condition:** Ticket NEED_INFORMATION dilengkapi pemilik.

**System behavior:** Kembalikan ke SUBMITTED dan simpan perubahan untuk diperiksa kembali.

**Exception:** Koordinator tetap dapat menutup proses lewat pembatalan yang sah, bukan menyamar sebagai pemilik.

### BR-007 - Transisi hanya melalui aksi bisnis

**Rule:** Status tidak dapat diubah bebas melalui PATCH ticket.

**Condition:** Semua perubahan status.

**System behavior:** Terapkan matriks pada Bagian 10; aksi ilegal menghasilkan konflik 409 setelah pemeriksaan izin.

**Exception:** Tidak ada VERIFIED atau REJECTED_RESOLUTION sebagai status tersendiri; keduanya merupakan keputusan verifikasi.

### BR-008 - Bentuk assignment harus eksklusif

**Rule:** INTERNAL mengisi internal_technician_id; EXTERNAL mengisi vendor_id dan personel opsional.

**Condition:** Pembuatan atau pergantian assignment.

**System behavior:** Periksa tipe, akun, status aktif, dan kecocokan afiliasi; tolak kolom jenis lain.

**Exception:** Nama personel vendor boleh belum tersedia; vendor tetap menjadi pelaksana yang bertanggung jawab.

### BR-009 - Satu assignment utama aktif

**Rule:** Satu ticket maksimal mempunyai satu assignment ACTIVE pada satu waktu.

**Condition:** Penugasan pertama atau pergantian.

**System behavior:** Kunci ticket dan gunakan partial unique index; periksa versi dan buat rantai previous_assignment_id.

**Exception:** Banyak tim aktif bersamaan berada di luar scope.

### BR-010 - Pergantian tidak mengulang waktu layanan

**Rule:** Pergantian mempertahankan nomor laporan, submitted_at, first_started_at, dan target yang sudah ada.

**Condition:** Assignment diganti.

**System behavior:** Akhiri assignment lama; buat baru; ubah ke ASSIGNED; histori tetap tersedia.

**Exception:** Target hanya boleh berubah melalui FR-021 dengan alasan tersendiri.

### BR-011 - Izin kerja mengikuti assignment aktif

**Rule:** Teknisi internal hanya menulis pada assignment aktif miliknya; koordinator menulis pekerjaan eksternal.

**Condition:** Transisi pekerjaan, log, atau resolusi.

**System behavior:** Validasi ulang sesaat sebelum commit; setelah diganti teknisi hanya mendapat arsip kontribusinya.

**Exception:** Koordinator tidak menggunakan jalur pencatatan vendor untuk menulis pekerjaan internal atas nama teknisi.

### BR-012 - Pelaksana dan pencatat berbeda

**Rule:** recorded_by selalu akun yang memasukkan data; identitas pelaksana mengikuti assignment dan snapshot saat pencatatan.

**Condition:** Log/resolusi vendor atau catatan yang dicatat belakangan.

**System behavior:** Simpan occurred_at dan recorded_at; jangan menafsirkan ulang pelaksana dari afiliasi terbaru.

**Exception:** Personel belum diketahui dicatat sebagai penyedia yang diketahui, bukan nama orang yang ditebak.

### BR-013 - Resolusi harus diperiksa

**Rule:** Satu ticket hanya boleh mempunyai satu resolusi PENDING; satu resolusi paling banyak satu verifikasi.

**Condition:** Pengajuan dan pemeriksaan hasil.

**System behavior:** Terima menutup ticket; kembalikan ke IN_PROGRESS; pengajuan ulang membuat resolusi baru.

**Exception:** Koordinator pencatat vendor boleh memverifikasi pada MVP, tetapi pencatatan dan pemeriksaan harus dua tindakan berbeda.

### BR-014 - Status akhir tidak dapat dibuka lewat edit biasa

**Rule:** CLOSED, REJECTED, dan CANCELLED adalah terminal pada rilis ini.

**Condition:** Permintaan perubahan pada ticket terminal.

**System behavior:** Tolak perubahan pekerjaan; kerusakan berikutnya menjadi ticket baru yang ditautkan ke laporan terdahulu bila pengguna berhak.

**Exception:** Permohonan reopen merupakan future scope; koreksi audit tetap berupa catatan administratif, bukan perbaikan ulang tersembunyi.

### BR-015 - Referensi historis dipertahankan

**Rule:** Data yang sudah direferensikan tidak dihapus secara cascade dan afiliasi historis tidak dipindahkan diam-diam.

**Condition:** Penonaktifan akun, vendor, teknisi, atau fasilitas.

**System behavior:** Gunakan is_active, foreign key RESTRICT, dan snapshot seperlunya; cegah nonaktif bila memegang tugas aktif.

**Exception:** Perpindahan vendor/personel atau fasilitas yang mengubah konteks lama memerlukan catatan master baru atau modul mutasi masa depan.

### BR-016 - Batas data berlaku pada semua kanal

**Rule:** Catatan INTERNAL dan kontak vendor tidak boleh terlihat oleh reporter.

**Condition:** Detail, timeline, lampiran, notifikasi, pencarian, dan hitungan.

**System behavior:** Terapkan filter yang sama pada semua keluaran; arsip teknisi lama hanya kontribusi sendiri.

**Exception:** Tautan ke laporan terkait tidak memberikan izin baru.

### BR-017 - Atomik, berversi, dan aman dicoba ulang

**Rule:** Perubahan ticket, assignment, hasil, serta histori wajib berhasil bersama.

**Condition:** Operasi perubahan domain.

**System behavior:** Gunakan transaksi, row lock, version, dan Idempotency-Key; key sama dan payload sama mengembalikan hasil terdahulu.

**Exception:** Usulan retensi key 24 jam; sesudah lewat tidak dijanjikan deduplikasi otomatis. Key sama berbeda isi menghasilkan 409.

### BR-018 - Berkas hanya sah setelah validasi

**Rule:** JPEG/PNG/WebP, maksimum 2.000.000 byte per berkas, maksimal tiga per tindakan.

**Condition:** Intent, unggah, konfirmasi, dan pengaitan.

**System behavior:** Periksa isi dan decode; bucket privat; key dibuat server; hak diperiksa ulang sebelum LINKED. Usulan batas total 12.000.000 byte per ticket.

**Exception:** Foto tidak wajib; penolakan foto tidak boleh memaksa pembatalan laporan teks.

### BR-019 - Demo tidak mengasumsikan email gratis

**Rule:** Akun demo diprovisi admin; pendaftaran publik dan pemulihan email bukan prasyarat MVP.

**Condition:** Aktivasi, pemulihan, atau rencana pilot nyata.

**System behavior:** Gunakan kata sandi awal individual, wajib ganti, dan prosedur pemulihan berizin; jangan menonaktifkan verifikasi publik demi menghindari SMTP.

**Exception:** Metode aktivasi/pemulihan operasional [NEEDS CLARIFICATION]; SMTP institusi atau OAuth hanya setelah persetujuan dan verifikasi.

### BR-020 - Batas aplikasi adalah pengaman biaya

**Rule:** Permintaan dan unggahan mempunyai batas; counter tidak hanya berada di memori proses serverless.

**Condition:** Akses berulang dan permintaan file.

**System behavior:** Simpan kuota/rate counter terpusat; batasi pagination; hentikan intent baru saat kapasitas aman terlampaui.

**Exception:** Gangguan kuota penyedia dapat menghentikan layanan lebih awal; batas aplikasi bukan jaminan biaya di luar paket.

### BR-021 - Notifikasi mengikuti event tersimpan

**Rule:** Notifikasi hanya untuk event berhasil dan penerima berizin.

**Condition:** Modul Versi 1 aktif.

**System behavior:** Simpan dalam transaksi, unique(event_id, recipient_id), ringkasan tanpa data sensitif.

**Exception:** Tanpa modul, pengguna tetap memperoleh status melalui pembacaan ticket; tidak ada jaminan pengiriman real-time.

### BR-022 - Definisi metrik tidak dicampur

**Rule:** Perbaikan selesai hanya ticket CLOSED; REJECTED/CANCELLED dilaporkan terpisah.

**Condition:** Agregasi Versi 1.

**System behavior:** Gunakan closed_at untuk penutupan dan submitted_at untuk laporan masuk; rata-rata hanya data waktu valid.

**Exception:** Dua hitungan dengan kelompok tanggal berbeda tidak otomatis menjadi persentase keberhasilan.

### BR-023 - Target waktu berupa snapshot

**Rule:** Jam target dihitung dalam durasi kalender pada prototipe; WAITING tidak menghentikannya.

**Condition:** Triage, revisi target, dan pembacaan overdue.

**System behavior:** Simpan versi rule dan nilai yang berlaku; overdue bila due_at terlewati dan ticket nonterminal; hitung saat dibaca.

**Exception:** Jam operasional, target riil, dan kebijakan berhenti SLA [NEEDS CLARIFICATION]; tidak diasumsikan sebagai kebijakan kampus.

### BR-024 - Duplikat tidak menggabungkan izin

**Rule:** Duplikat harus mengarah ke laporan utama sah tanpa siklus dan tidak menghapus sumber.

**Condition:** Penandaan duplikat Versi 1.

**System behavior:** Simpan relasi dan alasan; tampilkan pesan aman pada reporter sumber.

**Exception:** Penggabungan komentar/lampiran dan langganan otomatis laporan orang lain tidak termasuk rilis ini.

## 10. User Flow & System Flow

| Proses | User Action -> System Process -> System Response -> Next Process |
| --- | --- |
| Autentikasi | Pengguna login -> Auth memverifikasi dan API memeriksa akun/role -> sesi atau penolakan -> akses fungsi sesuai peran. |
| Laporan | Pelapor mengirim lokasi dan gejala -> validasi serta transaksi ticket/histori -> nomor SUBMITTED -> koordinator memeriksa. |
| Kelengkapan | Koordinator meminta informasi -> sistem menyimpan NEED_INFORMATION -> pemilik membaca permintaan -> pelapor melengkapi dan kembali SUBMITTED. |
| Internal | Koordinator memilih teknisi -> validasi akun dan assignment -> ASSIGNED -> teknisi memulai dan mencatat pekerjaan. |
| Eksternal | Koordinator memilih vendor -> validasi penyedia dan personel opsional -> ASSIGNED -> koordinator mencatat pekerjaan yang dilaporkan vendor. |
| Pergantian | Koordinator mengalihkan tugas -> akhiri lama dan buat baru secara atomik -> ASSIGNED dengan pelaksana baru -> pekerjaan dilanjutkan berdasarkan histori. |
| Selesai | Pelaksana mengajukan hasil -> resolusi PENDING dan RESOLVED -> koordinator memeriksa -> CLOSED jika diterima, IN_PROGRESS jika dikembalikan. |
| Master data | Admin mengubah data -> validasi referensi dan audit -> data aktif/nonaktif -> hanya data sah tersedia untuk operasi berikutnya. |
| Logout | Pengguna keluar -> sistem mencabut refresh token dan membersihkan cookie -> sesi browser berakhir -> login diperlukan lagi. |

### 10.1 Matriks transisi status

| Dari | Aksi | Aktor | Ke |
| --- | --- | --- | --- |
| SUBMITTED | REQUEST_INFORMATION / ACCEPT / REJECT | Koordinator | NEED_INFORMATION / TRIAGED / REJECTED |
| NEED_INFORMATION | PROVIDE_INFORMATION | Pelapor pemilik | SUBMITTED |
| TRIAGED | ASSIGN | Koordinator | ASSIGNED |
| ASSIGNED | START | Teknisi aktif; koordinator untuk eksternal | IN_PROGRESS |
| IN_PROGRESS | WAIT | Teknisi aktif; koordinator untuk eksternal | WAITING |
| WAITING | RESUME | Teknisi aktif; koordinator untuk eksternal | IN_PROGRESS |
| ASSIGNED, IN_PROGRESS, WAITING | REASSIGN | Koordinator | ASSIGNED; assignment baru |
| IN_PROGRESS | SUBMIT_RESOLUTION | Teknisi aktif; koordinator untuk eksternal | RESOLVED |
| RESOLVED | VERIFY_ACCEPT / VERIFY_RETURN | Koordinator | CLOSED / IN_PROGRESS |
| SUBMITTED, NEED_INFORMATION, TRIAGED | CANCEL | Pelapor pemilik atau koordinator | CANCELLED |
| ASSIGNED, IN_PROGRESS, WAITING | CANCEL | Koordinator | CANCELLED |
| CLOSED, REJECTED, CANCELLED | Tidak ada transisi operasional | Tidak ada | Terminal |

WAITING menggunakan reason_code seperti PART, ACCESS, VENDOR_SCHEDULE, atau OTHER, bukan satu status berbeda untuk setiap alasan. RESOLVED tetap mempertahankan assignment aktif sampai hasil diterima. Koordinator yang ingin mengganti pelaksana saat RESOLVED harus mengembalikan hasil terlebih dahulu. Verifikasi adalah tindakan dan record, bukan status VERIFIED.

### 10.2 Diagram alur utama - Mermaid
```mermaid
flowchart TD
  A[Pelapor mengirim laporan] --> B[SUBMITTED]
  B --> C{Pemeriksaan koordinator}
  C -->|Perlu informasi| D[NEED_INFORMATION]
  D -->|Pelapor melengkapi| B
  C -->|Ditolak dengan alasan| E[REJECTED]
  C -->|Valid| F[TRIAGED]
  F --> G{Pilih pelaksana}
  G -->|Internal| H[Teknisi aktif dengan akun]
  G -->|Eksternal| I[Vendor dan personel opsional]
  H --> J[ASSIGNED]
  I --> J
  J --> K[IN_PROGRESS]
  K -->|Kendala beralasan| L[WAITING]
  L -->|Lanjutkan| K
  K -->|Perlu pengalihan| M[Akhiri assignment lama dan buat baru]
  L -->|Perlu pengalihan| M
  M --> J
  K --> N[Ajukan resolusi: RESOLVED]
  N --> O{Koordinator memeriksa}
  O -->|Dikembalikan| K
  O -->|Diterima| P[CLOSED dan assignment berakhir]
  P --> Q[Histori tetap tersedia]
```
Diagram memusatkan jalur penyelesaian. Pembatalan mengikuti matriks, bukan panah bebas dari semua status.

### 10.3 Urutan transaksi kritis
**Pergantian:** request dan versi diterima -> otorisasi -> kunci ticket -> periksa kembali assignment dan versi -> akhiri assignment lama -> buat assignment baru -> ubah status/versi -> simpan histori dan audit -> commit -> respons. Bila Versi 1 aktif, notifikasi dimasukkan sebelum commit.

**Penutupan:** pilih resolusi PENDING -> cek kewenangan -> kunci ticket dan resolusi -> simpan verifikasi ACCEPTED -> ubah resolusi -> tutup assignment -> simpan CLOSED/closed_at dan histori -> commit. Tidak ada update sebagian bila salah satu langkah gagal.

## 11. Data Requirements
Sumber data domain berasal dari pengguna berwenang, master data yang disetujui unit, serta timestamp server. Data demo harus memakai identitas fiktif. Primary key domain memakai UUID; waktu tersimpan sebagai timestamptz dengan acuan UTC dan ditampilkan sesuai zona layanan, dengan Asia/Jakarta sebagai konfigurasi prototipe. Keterangan Y berarti wajib, N opsional, dan C wajib berdasarkan kondisi.

Atribut bersama untuk master data adalah id UUID (Y), created_at/updated_at timestamptz (Y), is_active boolean (Y). Catatan historis tidak mempunyai fitur pembaruan isi biasa. Baris yang mengelompokkan atribut bertipe sama mencantumkan setiap nama atribut secara eksplisit.

### 11.1 roles

Empat kode peran yang dikunci aplikasi. Digunakan oleh FR-001, FR-002.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| roles | id | smallint | Y | Identitas peran. |
|  | code | varchar(24) | Y | REPORTER, COORDINATOR, TECHNICIAN, ADMIN; unik. |

### 11.2 users

Profil aplikasi; identitas login tetap dikelola Auth. Digunakan oleh FR-001, FR-002.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| users | id | uuid | Y | Sama dengan ID auth.users. |
|  | role_id | smallint | Y | Peran utama yang ditetapkan admin. |
|  | display_name | varchar(120) | Y | Nama pengguna untuk aktivitas. |
|  | email | varchar(254) | Y | Kontak/login yang diselaraskan dengan Auth. |
|  | is_active, must_change_password | boolean | Y | Pembatasan akses akun dan kredensial awal. |
|  | created_at, updated_at | timestamptz | Y | Waktu pengelolaan profil. |

### 11.3 buildings

Daftar gedung yang dilayani. Digunakan oleh FR-003.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| buildings | code, name | varchar(80), varchar(160) | Y | Kode unik dan nama gedung dari pengelola. |

### 11.4 rooms

Lokasi ruangan atau area administratif. Digunakan oleh FR-003, FR-004.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| rooms | building_id | uuid | Y | Gedung induk. |
|  | code, name | varchar(80), varchar(160) | Y | Kode dan nama lokasi; area umum dapat didaftarkan. |

### 11.5 facility_categories

Jenis fasilitas, misalnya pendingin atau penerangan. Digunakan oleh FR-003.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| facility_categories | code, name | varchar(80), varchar(160) | Y | Kode dan nama kategori aset. |

### 11.6 facilities

Identitas fasilitas fisik yang dapat dilaporkan. Digunakan oleh FR-003, FR-004, FR-020.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| facilities | room_id, facility_category_id | uuid | Y | Lokasi dan kategori aset. |
|  | asset_code, name | varchar(80), varchar(160) | Y | Kode unik dan nama fasilitas. |

### 11.7 ticket_categories

Klasifikasi masalah untuk triage. Digunakan oleh FR-003, FR-006.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| ticket_categories | code, name | varchar(80), varchar(160) | Y | Kategori masalah terpisah dari jenis aset. |

### 11.8 vendors

Identitas penyedia jasa eksternal. Digunakan oleh FR-003, FR-008.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| vendors | code, name | varchar(80), varchar(160) | Y | Kode dan nama penyedia. |
|  | service_description | text | N | Layanan yang relevan. |
|  | contact_name, phone, email | varchar(120), varchar(40), varchar(254) | N | Kontak minimum; akses admin dan koordinator. |

### 11.9 technicians

Personel internal atau eksternal. Digunakan oleh FR-003, FR-007, FR-008, FR-009.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| technicians | name | varchar(120) | Y | Nama personel. |
|  | type | varchar(12) | Y | INTERNAL atau EXTERNAL. |
|  | user_id | uuid | C | Wajib internal, kosong eksternal pada rilis ini. |
|  | vendor_id | uuid | C | Wajib eksternal, kosong internal. |
|  | specialty | varchar(160) | N | Keterangan keahlian, bukan diagnosis otomatis. |

### 11.10 tickets

Catatan masalah dan posisi proses saat ini. Digunakan oleh FR-004 sampai FR-022.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| tickets | id, reporter_id, room_id | uuid | Y | ID ticket, pemilik, lokasi. |
|  | ticket_number | varchar(40) | Y | Nomor unik dari server. |
|  | facility_id, category_id | uuid | N/C | Aset opsional; kategori wajib saat TRIAGED. |
|  | title, description | varchar(160), text | Y | Judul dan gejala dari pelapor. |
|  | urgent_flag | boolean | Y | Masukan pelapor, bukan prioritas final. |
|  | priority, status | varchar(16), varchar(24) | N/Y | Prioritas wajib pada triage; status mengikuti Bagian 10. |
|  | location_snapshot | jsonb | Y | Nama gedung/ruang/aset saat pelaporan; koreksi dicatat. |
|  | submitted_at | timestamptz | Y | Waktu laporan diterima server. |
|  | first_triaged_at, first_started_at | timestamptz | N | Pertama kali valid ditriage dan dikerjakan. |
|  | closed_at, terminated_at | timestamptz | N | Closed untuk perbaikan; terminated juga untuk rejected/cancelled. |
|  | related_ticket_id | uuid | N | Laporan terdahulu untuk masalah berulang. |
|  | terminal_reason | text | N/C | Wajib penolakan atau pembatalan. |
|  | version | integer | Y | Naik pada perubahan untuk kendali konflik. |
|  | sla_rule_id, response_target_hours, resolution_target_hours | uuid, integer, integer | N | Snapshot target Versi 1. |
|  | response_due_at, due_at | timestamptz | N | Tenggat Versi 1; tidak wajib pada MVP. |
|  | duplicate_of_ticket_id | uuid | N | Rujukan duplikat khusus Versi 1. |

### 11.11 ticket_assignments

Periode tanggung jawab, bukan hanya nama teknisi terakhir. Digunakan oleh FR-007, FR-008, FR-009, FR-013, FR-014.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| ticket_assignments | id, ticket_id | uuid | Y | Identitas assignment dan laporan. |
|  | handler_type | varchar(12) | Y | INTERNAL atau EXTERNAL. |
|  | internal_technician_id, vendor_id, external_technician_id | uuid | C | Pola eksklusif sesuai BR-008. |
|  | assigned_by | uuid | Y | Koordinator yang membuat assignment. |
|  | assigned_at, ended_at | timestamptz | Y/N | Waktu awal dan akhir server. |
|  | status | varchar(16) | Y | ACTIVE, REASSIGNED, COMPLETED, CANCELLED. |
|  | previous_assignment_id | uuid | N | Rantai pengalihan pada ticket yang sama. |
|  | reason, end_reason | text | N/C | Alasan awal/pergantian/akhir sesuai tindakan. |
|  | handler_snapshot | jsonb | Y | Nama vendor/personel yang diketahui saat assignment. |

### 11.12 work_logs

Catatan pemeriksaan, progres, tindakan, dan kendala. Digunakan oleh FR-010, FR-011.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| work_logs | id, assignment_id, recorded_by | uuid | Y | Induk assignment dan akun pencatat. |
|  | event_type, visibility | varchar(32), varchar(12) | Y | Jenis pekerjaan dan PUBLIC/INTERNAL. |
|  | description | text | Y | Catatan pekerjaan. |
|  | wait_reason_code | varchar(24) | C | PART, ACCESS, VENDOR_SCHEDULE, OTHER saat WAIT. |
|  | occurred_at, recorded_at | timestamptz | Y | Waktu kejadian dan waktu server menerima. |
|  | performer_snapshot | jsonb | Y | Pelaksana yang diketahui pada saat catatan dibuat. |
|  | corrects_work_log_id | uuid | N | Koreksi tambahan terhadap catatan terdahulu. |

### 11.13 resolutions

Satu pengajuan hasil, dapat diulang sebagai record baru. Digunakan oleh FR-012, FR-013.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| resolutions | id, ticket_id, assignment_id, recorded_by | uuid | Y | Relasi laporan, penugasan, pencatat. |
|  | finding | text | N | Penyebab/temuan jika diketahui. |
|  | action_summary, test_result | text | Y | Tindakan dan hasil uji fungsi. |
|  | no_photo_reason | text | C | Wajib bila tidak melampirkan bukti foto. |
|  | occurred_at, recorded_at | timestamptz | Y | Waktu pekerjaan selesai dan pengajuan server. |
|  | status | varchar(12) | Y | PENDING, ACCEPTED, RETURNED. |
|  | performer_snapshot | jsonb | Y | Pelaksana pekerjaan yang diajukan. |

### 11.14 verifications

Keputusan koordinator atas satu hasil pekerjaan. Digunakan oleh FR-013.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| verifications | id, resolution_id, verified_by | uuid | Y | Identitas keputusan, hasil, pemeriksa. |
|  | decision | varchar(12) | Y | ACCEPTED atau RETURNED. |
|  | notes | text | Y | Dasar pemeriksaan; bukan sekadar klik selesai. |
|  | verified_at, recorded_at | timestamptz | Y | Waktu pemeriksaan dan waktu dicatat server. |

### 11.15 ticket_comments

Komunikasi singkat yang tidak menggantikan pekerjaan formal. Digunakan oleh FR-005, FR-016.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| ticket_comments | id, ticket_id, author_id | uuid | Y | Identitas komentar dan penulis. |
|  | comment_type, visibility | varchar(24), varchar(12) | Y | GENERAL, INFO_REQUEST, INFO_REPLY; PUBLIC/INTERNAL. |
|  | body | text | Y | Isi teks aman. |
|  | created_at | timestamptz | Y | Waktu server. |

### 11.16 attachments

Metadata, validasi, dan kaitan foto di object storage. Digunakan oleh FR-004, FR-011, FR-012, FR-017.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| attachments | id, uploaded_by | uuid | Y | ID dan pemilik intent. |
|  | purpose | varchar(16) | Y | REPORT, WORK_LOG, RESOLUTION. |
|  | ticket_id, work_log_id, resolution_id | uuid | N/C | Saat LINKED ticket wajib; log/resolusi sesuai purpose. |
|  | bucket, storage_key | varchar(80), text | Y | Bucket privat dan object key unik buatan server. |
|  | mime_type, size_bytes, reserved_bytes | varchar(80), bigint, bigint | Y | Jenis, ukuran tervalidasi, reservasi kuota sebelum validasi. |
|  | status, visibility | varchar(16), varchar(12) | Y | PENDING, VALIDATED, LINKED, REJECTED, EXPIRED; PUBLIC/INTERNAL. |
|  | created_at, upload_expires_at, validated_at, linked_at | timestamptz | Y/Y/N/N | Siklus file; kedaluwarsa mengikuti izin penyedia. |
|  | failure_reason | text | N | Alasan penolakan aman. |

### 11.17 ticket_status_histories

Perubahan status yang dapat direkonstruksi. Digunakan oleh FR-004 sampai FR-018.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| ticket_status_histories | id, ticket_id, changed_by | uuid | Y | Event dan pelaku. |
|  | from_status, to_status | varchar(24) | N/Y | from_status kosong hanya saat create. |
|  | reason, request_id | text, uuid | N/Y | Dasar perubahan dan korelasi operasi. |
|  | changed_at | timestamptz | Y | Waktu server. |

### 11.18 activity_logs

Audit perubahan nonstatus dan administrasi. Digunakan oleh FR-002, FR-003, FR-018.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| activity_logs | id | uuid | Y | ID event dapat dipakai untuk deduplikasi notifikasi. |
|  | actor_id, ticket_id | uuid | N | Pelaku sah dan ticket bila relevan. |
|  | action, resource_type, resource_id | varchar(64), varchar(48), text | Y | Jenis aktivitas dan rujukan objek; resource_id bukan FK universal. |
|  | safe_changes | jsonb | Y | Hanya field before/after yang diperlukan; tanpa token/password. |
|  | request_id, created_at | uuid, timestamptz | Y | Korelasi dan waktu server. |

### 11.19 idempotency_keys

Menjamin percobaan ulang tidak menggandakan operasi. Digunakan oleh FR-004, FR-007 sampai FR-014, FR-017.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| idempotency_keys | actor_id, key | uuid | Y | Pelaku dan key request. |
|  | operation, request_hash | varchar(120), varchar(64) | Y | Lingkup tindakan dan hash payload kanonik. |
|  | response_status, response_data | integer, jsonb | Y | Respons minimal tanpa rahasia untuk replay. |
|  | created_at, expires_at | timestamptz | Y | Usulan retensi 24 jam. |

### 11.20 rate_limit_buckets

Pembatasan terpusat lintas instance serverless. Digunakan oleh FR-001, FR-015, FR-017.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| rate_limit_buckets | key_hash, action | varchar(64), varchar(40) | Y | Hash IP/identitas atau pengguna dan kategori aksi. |
|  | window_start, expires_at | timestamptz | Y | Batas jendela dan retensi singkat. |
|  | request_count | integer | Y | Counter atomik; tidak bergantung memori proses. |

### 11.21 service_settings

Konfigurasi unit dan guardrail biaya. Digunakan oleh FR-003, FR-017.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| service_settings | id | smallint | Y | Singleton konfigurasi unit. |
|  | unit_name, timezone | varchar(160), varchar(64) | Y | Identitas dan zona layanan. |
|  | emergency_contact | text | N | Kanal resmi yang telah dikonfirmasi. |
|  | storage_soft_limit_bytes, storage_hard_limit_bytes | bigint | Y | Usulan 700 juta dan 800 juta byte untuk aplikasi. |
|  | ticket_upload_limit_bytes | bigint | Y | Usulan 12 juta byte per ticket. |
|  | updated_by, updated_at | uuid, timestamptz | Y | Admin dan waktu perubahan. |

### 11.22 notifications [Versi 1]

Pemberitahuan yang tahan percobaan ulang. Digunakan oleh FR-019.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| notifications | id, event_id, recipient_id, ticket_id | uuid | Y | Notifikasi, event audit, penerima, ticket. |
|  | type, safe_summary | varchar(40), text | Y | Jenis dan ringkasan tanpa informasi privat. |
|  | created_at, read_at | timestamptz | Y/N | Waktu notifikasi dan terbaca. |

### 11.23 sla_rules [Versi 1]

Konfigurasi target layanan berversi. Digunakan oleh FR-021.

| Entity | Attribute | Data type | Required | Description |
| --- | --- | --- | --- | --- |
| sla_rules | id | uuid | Y | Identitas satu versi aturan. |
|  | priority, version | varchar(16), integer | Y | Prioritas dan versi aturan. |
|  | response_hours, resolution_hours | integer | Y | Durasi kalender positif untuk simulasi/ketentuan yang disepakati. |
|  | is_active, created_at | boolean, timestamptz | Y | Aturan yang tersedia dan waktu dibuat. |

**Batas validasi usulan:** judul 10-160 karakter, deskripsi 20-5.000, komentar 1-2.000, dan catatan pekerjaan/hasil maksimal 5.000 karakter per field. String kosong setelah trim tidak memenuhi field wajib. Teks yang disimpan bukan HTML aktif. Nilai batas boleh direvisi melalui keputusan requirement, bukan dibiarkan berbeda antara API dan pengujian.

PUBLIC pada catatan/lampiran berarti boleh dilihat reporter yang berhak, bukan dapat diakses masyarakat umum. Data login/hash kata sandi berada pada layanan Auth, bukan tabel domain. Foto berada pada bucket, bukan bytea atau base64 dalam tabel. Data kontak vendor dikumpulkan hanya bila diperlukan. Penyimpanan jangka panjang dan penghapusan data operasional adalah [NEEDS CLARIFICATION].

## 12. Database Design

### 12.1 Kunci, relasi, dan constraint
Seluruh tabel domain ditempatkan pada skema privat yang tidak diekspos untuk penulisan langsung melalui Data API publik. Peran database aplikasi berbeda dari akun migrasi. Browser tidak memegang kredensial SQL. PostgreSQL menyediakan transaksi dan constraint sebagai fondasi integritas [S10, S11].

| Entity | PK / FK / Constraint | Requirement |
| --- | --- | --- |
| roles | PK id; UNIQUE code. | FR-001, FR-002 |
| users | PK/FK id -> auth.users; FK role_id -> roles; UNIQUE email ternormalisasi; tidak menyimpan password. | FR-001, FR-002 |
| buildings | PK id; UNIQUE code. | FR-003 |
| rooms | PK id; FK building_id -> buildings; UNIQUE(building_id, code). | FR-003, FR-004 |
| facility_categories | PK id; UNIQUE code. | FR-003 |
| facilities | PK id; FK room_id -> rooms; FK facility_category_id -> facility_categories; UNIQUE asset_code. | FR-003, FR-004, FR-020 |
| ticket_categories | PK id; UNIQUE code. | FR-003, FR-006 |
| vendors | PK id; UNIQUE code; hubungan historis tidak dihapus. | FR-003, FR-008 |
| technicians | PK id; FK user_id -> users UNIQUE ketika terisi; FK vendor_id -> vendors; CHECK bentuk tipe; afiliasi tervalidasi transaksi. | FR-003, FR-007, FR-008, FR-009 |
| tickets | PK id; UNIQUE ticket_number; FK reporter_id/room_id/facility_id/category_id; self FK related_ticket_id dan duplicate_of_ticket_id; FK sla_rule_id; CHECK version positif. | FR-004 sampai FR-022 |
| ticket_assignments | PK id; FK ticket/users/technicians/vendors/self; UNIQUE aktif per ticket melalui partial index; CHECK ended_at >= assigned_at; status ACTIVE iff ended_at NULL. | FR-007, FR-008, FR-009, FR-013, FR-014 |
| work_logs | PK id; FK assignment_id -> ticket_assignments; FK recorded_by -> users; self FK koreksi; catatan lama append-only. | FR-010, FR-011 |
| resolutions | PK id; FK ticket_id/assignment_id/recorded_by; partial UNIQUE ticket_id ketika status=PENDING; konsistensi assignment-ticket diperiksa dalam transaksi. | FR-012, FR-013 |
| verifications | PK id; UNIQUE/FK resolution_id -> resolutions; FK verified_by -> users; satu keputusan per pengajuan. | FR-013 |
| ticket_comments | PK id; FK ticket_id -> tickets; FK author_id -> users; tidak ada edit/hapus biasa. | FR-005, FR-016 |
| attachments | PK id; UNIQUE(bucket, storage_key); FK uploaded_by/ticket_id/work_log_id/resolution_id; CHECK bentuk purpose; kecocokan ticket/induk diuji transaksi. | FR-004, FR-011, FR-012, FR-017 |
| ticket_status_histories | PK id; FK ticket_id/changed_by; append-only oleh akun aplikasi. | FR-004 sampai FR-018 |
| activity_logs | PK id; FK actor_id/ticket_id ketika ada; indeks action/waktu; resource_type/id untuk audit multi-entitas, bukan relasi domain utama. | FR-002, FR-003, FR-018 |
| idempotency_keys | PK gabungan(actor_id, operation, key); FK actor_id -> users; simpan dengan transaksi domain; authorization diperiksa sebelum replay. | FR-004, FR-007 sampai FR-014, FR-017 |
| rate_limit_buckets | PK gabungan(key_hash, action, window_start); INDEX expires_at; count tidak negatif. | FR-001, FR-015, FR-017 |
| service_settings | PK id; FK updated_by -> users; CHECK batas positif dan soft<hard; perubahan dicatat audit. | FR-003, FR-017 |
| notifications [Versi 1] | PK id; FK event_id -> activity_logs; FK recipient_id/ticket_id; UNIQUE(event_id, recipient_id). | FR-019 |
| sla_rules [Versi 1] | PK id; UNIQUE(priority, version); aturan yang telah dipakai tidak ditulis ulang; satu versi aktif per prioritas. | FR-021 |

### 12.2 Kardinalitas dan konsistensi lintas tabel
roles ke users adalah 1:N; auth.users ke users adalah 1:0..1 selama provisioning dan 1:1 untuk akun aplikasi siap. buildings ke rooms, rooms ke facilities, serta facility_categories ke facilities adalah 1:N. Satu reporter memiliki banyak ticket. Satu ticket mempunyai banyak assignment sepanjang waktu, tetapi hanya satu ACTIVE.

Vendor memiliki banyak profil teknisi eksternal dan banyak assignment. Satu user teknisi internal terkait paling banyak satu profil technician. Assignment memiliki banyak work log dan resolusi. Satu resolusi memiliki nol atau satu verifikasi. Ticket memiliki banyak komentar, lampiran, histori, dan event audit. Relasi optional fasilitas memungkinkan laporan tanpa kode aset.

Kecocokan tipe teknisi, role akun, vendor-personel, assignment-ticket, dan lampiran-induk memerlukan pemeriksaan layanan dalam transaksi atau constraint trigger yang sesuai. CHECK satu baris tidak dipakai seolah dapat memeriksa seluruh tabel lain. Self-reference previous_assignment_id wajib menunjuk assignment terdahulu pada ticket yang sama. Status CLOSED mensyaratkan hasil ACCEPTED dan tidak memiliki assignment aktif.

Identitas vendor pada assignment disimpan langsung, bukan dihitung ulang dari afiliasi personel sekarang. Koreksi nama tidak mengubah snapshot historis. Mutasi penempatan aset bukan bagian MVP; koreksi lokasi pada ticket tetap menyimpan jejak sebelum/sesudah.

### 12.3 Indeks dan transaksi

| Tabel | Indeks yang direncanakan | Tujuan |
| --- | --- | --- |
| tickets | UNIQUE ticket_number; (reporter_id, submitted_at, id); (status, submitted_at, id) | Daftar milik pelapor dan antrean stabil. |
| tickets | (room_id, status); (facility_id, submitted_at); (due_at) parsial nonterminal pada Versi 1 | Filter lokasi, riwayat aset, dan keterlambatan. |
| ticket_assignments | UNIQUE(ticket_id) WHERE status=ACTIVE; (internal_technician_id, status); (ticket_id, assigned_at) | Satu penanggung jawab dan pembacaan riwayat. |
| work_logs / resolutions / verifications | assignment_id dan waktu; UNIQUE resolusi PENDING per ticket; UNIQUE verifications.resolution_id | Kronologi dan pencegahan pengajuan/keputusan ganda. |
| comments / histories / activity_logs | (ticket_id, waktu, id); audit(action, created_at) | Pagination riwayat serta korelasi audit. |
| attachments | UNIQUE(bucket, storage_key); (uploaded_by, status); (status, upload_expires_at) | Kepemilikan, kuota, dan pembersihan objek yatim. |
| notifications | UNIQUE(event_id, recipient_id); (recipient_id, read_at, created_at) | Deduplikasi dan daftar notifikasi Versi 1. |
| Tabel teknis | PK idempotency dan rate buckets; INDEX expires_at | Percobaan ulang dan pembersihan retensi. |

Pencarian awal memakai nomor ticket dan kata pada judul/deskripsi yang terparameterisasi dengan batas data kecil. Indeks teks khusus hanya ditambahkan setelah hasil uji menunjukkan kebutuhan. Tidak ada Elasticsearch atau layanan pencarian terpisah. Query SQL menggunakan parameter dan daftar kolom pengurutan yang diizinkan.

### 12.4 ERD inti - Mermaid
```mermaid
erDiagram
  AUTH_USERS ||--o| USERS : identity
  ROLES ||--o{ USERS : grants
  BUILDINGS ||--o{ ROOMS : contains
  ROOMS ||--o{ FACILITIES : locates
  FACILITY_CATEGORIES ||--o{ FACILITIES : categorizes
  USERS ||--o{ TICKETS : reports
  ROOMS ||--o{ TICKETS : location
  FACILITIES o|--o{ TICKETS : optional_asset
  TICKET_CATEGORIES o|--o{ TICKETS : classification
  USERS o|--o| TECHNICIANS : internal_account
  VENDORS o|--o{ TECHNICIANS : external_affiliation
  TICKETS ||--o{ TICKET_ASSIGNMENTS : history
  TECHNICIANS o|--o{ TICKET_ASSIGNMENTS : internal_or_external_person
  VENDORS o|--o{ TICKET_ASSIGNMENTS : external_provider
  TICKET_ASSIGNMENTS o|--o| TICKET_ASSIGNMENTS : replaces
  TICKET_ASSIGNMENTS ||--o{ WORK_LOGS : records
  TICKET_ASSIGNMENTS ||--o{ RESOLUTIONS : submits
  TICKETS ||--o{ RESOLUTIONS : results
  RESOLUTIONS ||--o| VERIFICATIONS : decision
  TICKETS ||--o{ TICKET_COMMENTS : discussion
  TICKETS o|--o{ ATTACHMENTS : linked_evidence
  WORK_LOGS o|--o{ ATTACHMENTS : work_evidence
  RESOLUTIONS o|--o{ ATTACHMENTS : result_evidence
  TICKETS ||--o{ TICKET_STATUS_HISTORIES : transitions
  TICKETS o|--o{ ACTIVITY_LOGS : audit
```
Relasi technician pada diagram merangkum dua FK berbeda pada assignment; bentuk eksklusifnya tetap mengikuti kamus data. Dua reference file optional tidak berarti satu lampiran boleh melekat pada work log dan resolusi sekaligus.

### 12.5 ERD pendukung - Mermaid
```mermaid
erDiagram
  USERS ||--o{ IDEMPOTENCY_KEYS : request_owner
  USERS ||--o{ ACTIVITY_LOGS : actor
  USERS ||--o{ SERVICE_SETTINGS : config_editor
  USERS ||--o{ NOTIFICATIONS : recipient
  ACTIVITY_LOGS ||--o{ NOTIFICATIONS : event
  TICKETS ||--o{ NOTIFICATIONS : context
  SLA_RULES o|--o{ TICKETS : target_snapshot
  TICKETS o|--o{ TICKETS : related_or_duplicate
  RATE_LIMIT_BUCKETS {
    string key_hash PK
    string action PK
    timestamp window_start PK
    integer request_count
    timestamp expires_at
  }
```
RATE_LIMIT_BUCKETS memakai hash scope permintaan sehingga tidak memiliki FK domain. NOTIFICATIONS dan SLA_RULES hanya diwajibkan ketika fitur Versi 1 terkait diaktifkan. FK aktor pada work log, resolusi, verifikasi, komentar, lampiran, histori, dan assignment mengikuti tabel 12.1 meskipun tidak diulang pada diagram inti.

## 13. API Requirements
### 13.1 Kontrak umum
Semua endpoint aplikasi memakai prefiks /api/v1 dan HTTPS. Identitas browser diverifikasi melalui sesi cookie server-side; request perubahan memerlukan perlindungan CSRF dan pemeriksaan Origin. Role atau actor_id pada body tidak dipercaya. Kredensial SQL maupun kunci administratif Auth/Storage tidak diberikan ke browser.

Respons berhasil berisi data dan, untuk daftar, meta.pagination. Respons gagal berisi error.code, message, field_errors bila relevan, serta request_id. Nilai 200 dipakai untuk pembacaan/perubahan, 201 untuk pembuatan record, dan 204 untuk logout atau pembatalan upload tanpa isi. Pembaruan ticket membawa expected_version. Pembuatan/penggantian resource bisnis membawa Idempotency-Key dengan masa replay 24 jam.

Kode actor pada tabel: R = reporter pemilik; K = koordinator; T = teknisi internal aktif; A = admin; U = akun aktif dengan scope sesuai resource. K pada work log dan resolusi hanya mewakili pekerjaan EXTERNAL. Endpoint ini merupakan kontrak rancangan, bukan kode implementasi.

### 13.2 Akun dan sesi

| Method | Endpoint | Actor | Description | Request | Response |
| --- | --- | --- | --- | --- | --- |
| POST | /auth/login | Publik | FR-001; verifikasi login | email, password | 200 sesi cookie; identitas aman |
| POST | /auth/refresh | Sesi refresh | FR-001; pembaruan sesi | cookie refresh dan CSRF | 200 sesi diperbarui |
| GET | /auth/me | U | FR-001; profil saat ini | cookie sesi | 200 profil dan peran |
| POST | /auth/password | U | FR-001; ganti sandi | sandi lama/awal dan baru | 200; login ulang bila diperlukan |
| POST | /auth/logout | Sesi | FR-001; keluar | cookie dan CSRF | 204; cookie dibersihkan |
| GET | /admin/users | A | FR-002; daftar akun | q, page, page_size | 200 daftar terbatas |
| POST | /admin/users | A | FR-002; akun demo baru | nama, email, role | 201 akun; kredensial awal sekali |
| PATCH | /admin/users/{id} | A | FR-002; profil/akses | perubahan, alasan | 200 profil tanpa rahasia |
| POST | /admin/users/{id}/reset-credentials | A | FR-002; pemulihan demo | alasan, referensi verifikasi | 200 kredensial awal sekali |

### 13.3 Siklus laporan dan pekerjaan

| Method | Endpoint | Actor | Description | Request | Response |
| --- | --- | --- | --- | --- | --- |
| POST | /tickets | R | FR-004; laporan baru | lokasi, uraian, aset/foto opsional | 201 ticket dan version |
| GET | /tickets | R/K/T | FR-015; daftar berizin | q, status, page, page_size | 200 daftar dan total berizin |
| GET | /tickets/{id} | R/K/T | FR-015; detail berizin | ID ticket | 200 data yang diizinkan |
| POST | /tickets/{id}/information | R | FR-005; lengkapi | jawaban, perubahan, foto, versi | 201 tanggapan; SUBMITTED |
| POST | /tickets/{id}/triage | K | FR-005/006; keputusan | aksi, kategori/prioritas, alasan, versi | 200 status dan version |
| POST | /tickets/{id}/assignments | K | FR-007/008/009; assign/reassign | pelaksana, previous_id, alasan, versi | 201 assignment; ASSIGNED |
| PATCH | /assignments/{id}/personnel | K | FR-009; lengkapi personel | personel, versi; belum ada pekerjaan | 200 assignment dan audit |
| POST | /tickets/{id}/transitions | T/K/R* | FR-010/014; aksi terkendali | START/WAIT/RESUME/CANCEL; versi | 200 status dan version |
| POST | /tickets/{id}/work-logs | T/K | FR-011; catatan pekerjaan | assignment, uraian, waktu, foto | 201 work log |
| POST | /tickets/{id}/resolutions | T/K | FR-012; ajukan hasil | assignment, tindakan, uji, foto/alasan | 201 resolusi; RESOLVED |
| POST | /resolutions/{id}/verifications | K | FR-013; keputusan hasil | ACCEPTED/RETURNED, catatan, versi | 201 verifikasi; status ticket |
| POST | /tickets/{id}/comments | R/K/T | FR-016; tanggapan | body, visibility | 201 komentar |
| GET | /tickets/{id}/timeline | R/K/T | FR-018; riwayat berizin | cursor/halaman terbatas | 200 event tersaring |

### 13.4 Lampiran dan operasi teknis

| Method | Endpoint | Actor | Description | Request | Response |
| --- | --- | --- | --- | --- | --- |
| POST | /attachments/upload-intents | U | FR-017; reservasi unggah | purpose, induk bila ada, ukuran/mime | 201 ID, URL unggah, expiry |
| POST | /attachments/{id}/complete | Pemilik | FR-017; validasi foto | ID intent; tanpa kirim ulang file | 200 VALIDATED atau error |
| POST | /attachments/{id}/cancel | Pemilik | FR-017; batalkan yatim | ID intent belum LINKED | 204; cleanup terjadwal/manual |
| GET | /attachments/{id}/access | U berizin | FR-017; akses foto | ID lampiran LINKED | 200 URL baca bertenggat |
| GET | /admin/audit-logs | A | FR-018; audit administratif | action, rentang, pagination | 200 metadata administratif |
| GET | /health | Publik | Pemeriksaan hidup minimal | Tidak ada | 200/503; tanpa detail server |
| GET | /admin/operations | A | Kuota dan status aplikasi | Tidak ada | 200 penggunaan terhitung, status |
| POST | /admin/maintenance | A | Cleanup yatim/TTL | mode terbatas, batch, alasan | 200 jumlah dibersihkan; audit |

### 13.5 Referensi dan fitur Versi 1

| Method | Endpoint | Actor | Description | Request | Response |
| --- | --- | --- | --- | --- | --- |
| GET | /reference-data | U | FR-003; pilihan berizin | jenis referensi, parent_id | 200 referensi aktif; kontak tersaring |
| GET | /admin/master-data/{entity} | A | FR-003; kelola daftar | q, status, pagination | 200 daftar |
| POST | /admin/master-data/{entity} | A | FR-003; buat master | field entity yang diizinkan | 201 master |
| PATCH | /admin/master-data/{entity}/{id} | A | FR-003; koreksi/nonaktif | field diizinkan, alasan | 200 master dan audit |
| GET/PATCH | /admin/service-settings | A | FR-003; konfigurasi unit | field batas, kanal darurat valid | 200 konfigurasi aman |
| GET | /notifications | U | FR-019; daftar Versi 1 | unread_only, pagination | 200 notifikasi milik akun |
| PATCH | /notifications/{id}/read | Pemilik | FR-019; terbaca | Tidak ada perubahan isi | 200 read_at |
| GET | /dashboard | R/K/T | FR-020; ringkasan Versi 1 | periode, lokasi berizin | 200 metrik sesuai role |
| GET | /facilities/{id}/history | K | FR-020; arsip Versi 1 | pagination, periode | 200 laporan fasilitas |
| GET/POST | /admin/sla-rules | A | FR-021; rule Versi 1 | prioritas, jam, versi | 200 daftar / 201 versi baru |
| POST | /tickets/{id}/service-target | K | FR-021; revisi beralasan | target/priority, alasan, versi | 200 snapshot dan audit |
| POST | /tickets/{id}/duplicate | K | FR-022; duplikat Versi 1 | ticket utama, alasan, versi | 200 REJECTED dan referensi |

*R pada endpoint transitions hanya boleh CANCEL sebelum penugasan. GET/PATCH atau GET/POST pada satu baris menunjukkan dua metode pada resource yang sama, bukan satu metode baru.

Daftar entity pada master-data dikunci: buildings, rooms, facilities, facility-categories, ticket-categories, vendors, technicians. Endpoint generik ini tidak menerima nama tabel arbitrer. Roles hanya dapat dipilih dari empat nilai; tidak ada pembuat role/permission bebas pada MVP. Pengaitan attachment_ids berlangsung pada transaksi create/information/work-log/resolution, bukan endpoint yang dapat menautkan file ke sembarang tabel.

/health tidak menjalankan query berat atau mengungkap kredensial. /admin/operations hanya menyajikan pemakaian domain/objek yang dapat dihitung aplikasi; kuota egress dan compute resmi tetap diperiksa pada dashboard penyedia. Cleanup dijalankan dalam batch kecil, tidak menghapus file LINKED, dan menghormati masa izin unggah yang masih hidup. Cadangan database bukan respons download besar dari Vercel Function; operator menjalankannya dari lingkungan pengembangan terotorisasi.

**Validasi dan HTTP:** 400 untuk JSON rusak; 401 untuk sesi tidak sah; 403 untuk aksi terlarang pada objek yang boleh diketahui; 404 untuk tidak ditemukan/objek di luar akses; 409 untuk versi, status, atau keunikan bertentangan; 413 ukuran payload/berkas; 415 jenis tidak didukung; 422 field tidak valid; 429 pembatasan request; 503 layanan sementara gagal; 500 kesalahan tak terduga. Pesan kesalahan tidak membocorkan SQL, token, atau isi file privat.

## 14. System Architecture
### 14.1 Arsitektur yang dipilih
Arsitektur utama adalah **modular monolith**: satu proyek Next.js untuk client dan API, dengan modul layanan domain yang terpisah menurut tanggung jawab. Next.js Route Handlers menyediakan endpoint HTTP di aplikasi yang sama [S12]. Pemisahan dilakukan pada kode dan tanggung jawab, bukan dengan menambah server untuk setiap modul.

Client menjalankan interaksi pengguna dan mengirim data ke API. Backend memverifikasi identitas, mengecek aturan, menjalankan transaksi, dan menyaring respons. PostgreSQL menyimpan data relasional; Supabase Auth mengelola identitas login; Supabase Storage menyimpan foto privat. Tidak ada API berbayar yang diperlukan untuk menyelesaikan alur inti.

Modul domain terdiri atas Identity/Access, Master Data, Ticket/Triage, Assignment, Work/Resolution/Verification, Attachment, serta History. Notification dan Service Target diaktifkan pada Versi 1. Modul tidak memanggil endpoint sendiri melalui HTTP untuk proses internal; lapisan layanan digunakan bersama agar validasi tidak terduplikasi.

### 14.2 Batas kepercayaan dan transaksi
Browser hanya mengakses API aplikasi, endpoint autentikasi melalui backend, dan URL unggah/baca yang telah diotorisasi. Domain database tidak dapat ditulis langsung menggunakan publishable key. Koneksi SQL server melalui Supabase transaction pooler, dengan pool per instance kecil, TLS, dan konfigurasi driver yang sesuai; migrasi/backup memakai koneksi administratif yang berbeda [S06].

Satu operasi kritis memakai satu transaksi koneksi yang sama. Mematikan prepared statement persisten sesuai kebutuhan pooler tidak berarti menghapus parameterisasi query. Peran runtime tidak mendapat hak migrasi atau DDL, serta tidak mendapat UPDATE/DELETE untuk histori append-only.

### 14.3 Diagram arsitektur - Mermaid
```mermaid
flowchart TD
  U[Browser pengguna] -->|HTTPS dan cookie sesi| V[Next.js di Vercel Hobby]
  V --> A[API dan pemeriksaan izin]
  A --> S[Layanan domain FixFlow]
  A -->|Verifikasi identitas| AU[Supabase Auth]
  S --> R[Repository dan transaksi]
  R --> P[Supabase transaction pooler]
  P --> DB[(PostgreSQL: skema domain privat)]
  S -->|Izin dan validasi foto| ST[Supabase Storage: bucket privat]
  U -->|Unggah langsung dengan izin terbatas| ST
  S --> H[Histori dan audit]
  H --> DB
  S --> N[Notifikasi Versi 1]
  N --> DB
  OP[Operator berwenang] -->|Migrasi dan cadangan terkontrol| DB
```

### 14.4 Lingkungan
Development menggunakan lingkungan lokal dan data uji. Demo daring memakai satu project Supabase dan satu deployment utama Vercel; lingkungan preview tidak diarahkan ke data nyata. Aplikasi tidak bergantung pada file lokal serverless, proses yang hidup terus, atau pekerjaan yang dilanjutkan tanpa menunggu commit setelah respons dikirim.

Hosting frontend/API dapat diganti karena aturan domain dan SQL tidak diletakkan dalam fitur eksklusif penyedia. Namun migrasi hosting tetap memerlukan pengujian Auth, koneksi database, upload, dan runtime; bukan sekadar mengganti alamat deploy.

## 15. Recommended Tech Stack

| Komponen | Pilihan | Alasan dan batas |
| --- | --- | --- |
| Frontend dan backend | Next.js + TypeScript; Route Handlers pada runtime Node.js | Sesuai proposal dan kemampuan awal; satu repositori dan deployment, namun kontrak API/domain tetap eksplisit [S12]. |
| Database | PostgreSQL di Supabase Free | Relasi, transaksi, foreign key, dan indeks mendukung penugasan historis dan konflik data [S10, S11]. |
| Akses data | Repository SQL terparameterisasi dengan driver Postgres.js; migrasi SQL berversi | Transaksi eksplisit dan pooler sesuai serverless; ORM tidak diwajibkan [S06]. |
| Authentication | Supabase Auth; backend mengelola alur sesi | Tidak membangun penyimpanan password sendiri; pengguna tetap mempunyai profil/role aplikasi [S13, S14]. |
| Storage | Supabase Storage, bucket privat | Berkas tidak berada dalam database atau filesystem fungsi; izin baca/unggah dibatasi [S07]. |
| Validasi | Zod sebagai validator request yang direkomendasikan | Skema input terpusat dan dapat diuji. Versi dipilih serta dikunci saat setup; bukan alasan mengganti requirement. |
| API dan dokumentasi | REST JSON; spesifikasi OpenAPI yang mengikuti Bagian 13 | Mudah diuji dan tidak membutuhkan layanan dokumentasi berbayar. |
| Version control | Git dan GitHub | Riwayat perubahan, ulasan, isu, dan artefak pengujian. Jangan menyimpan rahasia atau cadangan pribadi di repo. |
| Testing | Vitest, Playwright, dan uji integrasi PostgreSQL lokal | Pisahkan aturan domain, kontrak API, transaksi, dan skenario lintas role; pengujian berat dilakukan lokal. |
| Deployment utama | Vercel Hobby + Supabase Free + subdomain penyedia | Sasaran Rp0 demonstrasi pribadi dengan syarat dan kuota yang diperiksa, bukan layanan produksi tanpa batas [S01, S02]. |

### 15.1 Rencana biaya layanan
Informasi paket berikut merupakan hasil pemeriksaan dokumentasi resmi pada 20 September 2026. Jumlah pengguna yang diperbolehkan paket bukan jaminan bahwa seluruh beban aplikasi dapat dilayani sekaligus.

| Layanan | Batas relevan yang terverifikasi | Dampak pada rancangan |
| --- | --- | --- |
| Vercel Hobby [S01] | Gratis untuk personal/nonkomersial; antara lain 1 juta function invocations, 4 jam Active CPU, 360 GB-jam memori terprovisi, dan 100 GB Fast Data Transfer dalam alokasi paket. | Berlaku untuk demo pribadi yang memenuhi syarat. Penggunaan institusional tidak otomatis tercakup; jika limit habis, fitur dapat terhenti hingga reset. |
| Vercel Functions [S05] | Batas payload request/response 4,5 MB. | Foto diunggah langsung ke object storage, bukan tiga foto dalam satu request fungsi. |
| Supabase Free [S02] | 500 MB database, 1 GB file storage, 5 GB egress serta 5 GB cached egress, 50.000 MAU; maksimal dua project aktif; dapat pause setelah satu minggu tidak aktif. | Gunakan data kecil, pantau file/transfer, dan periksa status project sebelum demo. Jangan membuat ping palsu sebagai pengganti kebijakan layanan. |
| Supabase Auth SMTP [S03] | SMTP bawaan bukan layanan email produksi; penerima dibatasi ke alamat tim dan batas saat diperiksa dua pesan per jam. | Akun demo dibuat admin. Aktivasi/pemulihan akun nyata membutuhkan jalur yang disetujui, bukan asumsi email gratis. |
| Vercel Cron Hobby [S04] | Frekuensi paling sering sekali sehari; waktu pemanggilan tidak presisi per menit. | Indikator overdue dihitung saat baca. Tidak ada reminder tiap menit atau eskalasi otomatis yang menjadi ketergantungan. |
| Cadangan [S02, S15] | Pencadangan otomatis tidak termasuk Free; backup database tidak memuat byte objek Storage. | Cadangan terkontrol mencakup SQL, objek penting, manifest, dan prosedur Auth yang diuji. |
| Domain dan notifikasi | Subdomain hasil deployment; notifikasi hanya dalam aplikasi. | Tidak membeli domain, SMS, API WhatsApp, atau layanan email untuk memenuhi MVP. |

### 15.2 Anggaran kapasitas aplikasi
Sebagai simulasi, 100 laporan dengan rata-rata empat foto 250.000 byte memerlukan sekitar 100.000.000 byte, belum termasuk unggahan sementara dan metadata. Jika file yang sama diunduh sepuluh kali, transfer dapat mendekati 1 GB tanpa memperhitungkan cache. Ini perhitungan perencanaan, bukan kuota tambahan dari penyedia.

Usulan pengaman aplikasi: peringatan Storage 700 MB dan penghentian intent unggah baru pada 800 MB, dengan reservasi untuk unggahan yang masih hidup. Maksimum per file 2 MB, tiga file per tindakan, dan 12 MB per ticket. Pembatasan ini tidak menghapus bukti lama otomatis. Ketika upload ditahan, pelaporan teks dan pencatatan pekerjaan tetap dipertahankan selama database tersedia.

Penggunaan database diperingatkan secara operasional sebelum mendekati 400 MB dari alokasi 500 MB; log teknis berumur pendek dibersihkan, tetapi histori bisnis tidak dihapus diam-diam. Kuota egress/compute resmi diperiksa operator karena tidak seluruh metrik tersedia bagi aplikasi. Foto tidak diambil berulang melalui polling; notifikasi dibaca saat diminta atau setelah tindakan.

**Target biaya tambahan: Rp0.** Tidak termasuk laptop, internet yang sudah dimiliki, tenaga pengembang, maupun biaya fisik teknisi/vendor/suku cadang. Jangan mengaktifkan trial berbayar, add-on, atau upgrade otomatis untuk memenuhi acceptance criteria. Data penting harus tetap dapat diekspor ketika keputusan hosting berubah.

### 15.3 Alternatif hosting tanpa menambah layanan wajib
**Cloudflare Workers Free** dapat dipertimbangkan melalui jalur deployment yang didokumentasikan untuk Next.js, tetapi bukan pengganti tanpa pengujian. Batas yang relevan adalah 100.000 request per hari dan 10 ms CPU per pemanggilan pada paket Free. Kompatibilitas runtime, koneksi PostgreSQL, validasi/decode gambar, dan library perlu diuji terlebih dahulu [S16, S17]. Tidak ada klaim bahwa keseluruhan aplikasi pasti muat di batas CPU tersebut.

Hosting statis saja tidak menjalankan API dan transaksi FixFlow. Memindahkan aplikasi menjadi static export tanpa backend pengganti bukan solusi untuk menggratiskan deployment. Bila backend terpisah diwajibkan dosen, kebutuhan ini harus diputuskan sebelum implementasi dan diuji kelayakan biaya ulang, bukan membangun Express serta Next.js API sekaligus.

Untuk pemakaian resmi kampus, izin penggunaan layanan, pengelola akun hosting, pengolahan data, serta kebutuhan availability adalah [NEEDS CLARIFICATION]. Infrastruktur kampus hanya dianggap opsi tanpa biaya tambahan setelah ketersediaan dan izinnya dikonfirmasi.

## 16. Security Requirements

| Risiko / area | Kebutuhan mitigasi | Verifikasi |
| --- | --- | --- |
| Autentikasi | Auth memverifikasi kredensial; backend tidak hanya percaya session object dari client. Akun tidak aktif atau profil belum siap ditolak. | Uji token tidak sah, profil hilang, dan penonaktifan saat masih login. |
| Kata sandi | Hash dikelola Supabase Auth; password tidak disalin ke tabel atau log. Usulan minimal 12 karakter dan kredensial awal wajib diganti [S14]. | Cari kebocoran di log/repo; uji kewajiban penggantian sandi. |
| Otorisasi / IDOR | Periksa role, objek, assignment aktif, serta visibility pada setiap endpoint; deny by default [S08]. | Uji matriks empat role terhadap objek milik orang lain. |
| SQL injection | Query terparameterisasi; sort/jenis master di-allowlist; tidak membentuk SQL dari nama tabel kiriman pengguna. | Kirim karakter khusus dan payload query; pastikan data/struktur tidak berubah. |
| XSS | Teks tidak dieksekusi sebagai HTML; larang SVG/HTML sebagai lampiran; gunakan kebijakan browser yang membatasi skrip. | Payload script pada komentar dan nama file tidak dijalankan. |
| CSRF dan sesi | Cookie Secure, HttpOnly pada alur backend-only, SameSite yang sesuai; pemeriksaan Origin dan token CSRF pada perubahan. Tidak menerima mutasi lewat GET. | Request lintas origin tanpa token sah ditolak, termasuk login/logout. |
| Rahasia layanan | Kunci hak tinggi hanya konfigurasi server; kredensial migrasi terpisah; tidak memakai prefiks yang diekspos ke client. | Periksa bundle, respons, log, repo, dan deployment preview. |
| Upload | Allowlist jenis, batas ukuran/dimensi, signature dan decode; nama objek acak; bucket privat; key tidak dapat ditimpa setelah validasi [S09]. | File berganti ekstensi, gambar rusak, file terlalu besar, dan akses tanpa izin ditolak. |
| Penyalahgunaan request | Rate counter terpusat untuk login, mutasi, dan upload; tanggapi 429 dengan retry_after. | Uji dua instance tetap berbagi batas, bukan hanya memori lokal. |
| Kebocoran cache | Data berautentikasi dan URL privat tidak disimpan pada cache publik bersama; jangan cache role lama lintas request. | Akun B tidak menerima respons ter-cache milik A. |
| Audit / backup | Log aman, akses minimum, ekspor terenkripsi dan terpisah dari repo publik. | Periksa konten cadangan/log dan lakukan pemulihan terkontrol. |

**Sesi dan pencabutan:** masa berlaku access token, refresh, dan logout mengikuti mekanisme Supabase yang dipilih dan diuji. Pencabutan refresh token tidak otomatis membuat salinan access token yang telah diterbitkan langsung tidak berlaku; jangan menjanjikan pencabutan instan hanya dari penghapusan cookie [S13]. Untuk tindakan sensitif, backend wajib memverifikasi status sesi melalui session_id ke sumber sesi server yang otoritatif, selain memeriksa is_active. Pemeriksaan ini menggunakan session_id pada token dan record sesi otoritatif layanan Auth melalui fungsi atau akses baca server yang dibatasi hanya untuk verifikasi sesi. Izin ini terpisah dari hak runtime skema domain dan tidak membuka seluruh tabel Auth; tidak diperlukan tabel password/sesi tiruan di domain. Tidak ada kredensial Auth mentah di tabel domain.

**Usulan rate limit awal:** login 10 percobaan per 15 menit per kombinasi alamat sumber dan identitas ternormalisasi; mutasi domain 30 per menit per akun; intent upload 10 per 10 menit per akun; pembacaan 120 per menit per akun. Nilai diuji dengan pola pengguna di jaringan kampus bersama agar tidak mengunci seluruh unit. Penyimpanan hash batas rate memakai retensi singkat, bukan pelacakan pengguna tanpa batas.

**Privasi foto:** pengunggah diminta menghindari wajah, dokumen pribadi, layar berisi data sensitif, dan detail yang tidak diperlukan. Usulan batas decode 12 megapiksel untuk mengurangi gambar yang membebani memori; metadata yang tidak dibutuhkan dibuang bila pemrosesan gambar tersedia dan teruji. Validasi gambar bukan klaim bahwa sistem menyediakan antivirus lengkap.

## 17. Non-Functional Requirements

| ID / aspek | Requirement dan ukuran | Bukti penerimaan |
| --- | --- | --- |
| NFR-01 Performance | p95 API daftar/detail <3 detik pada 1.000 ticket dan 10 pengguna bersamaan; foto/cold start dilaporkan terpisah. | Laporan hasil uji lokal/staging dengan lingkungan dan kuota dicatat. |
| NFR-02 Security | Semua endpoint bisnis/file mempunyai uji role dan objek; tidak ada temuan kritis/tinggi terkait alur inti yang belum diperbaiki. | Matriks otorisasi, hasil uji, pemeriksaan rahasia. |
| NFR-03 Availability | Tidak menjanjikan uptime produksi pada free tier. Tersedia pesan gangguan dan prosedur layanan manual unit. | Simulasi provider tidak tersedia; aplikasi tidak menyatakan data tersimpan. |
| NFR-04 Reliability | Tidak ada perubahan sebagian; retry kunci sama dalam 24 jam tidak menggandakan operasi. | Uji rollback, konflik bersamaan, jaringan putus setelah commit. |
| NFR-05 Scalability | Scope satu unit; daftar selalu dipaginasi; koneksi database dibatasi; tidak ada muatan foto dalam JSON daftar. | Uji 1.000 ticket, rencana indeks, dan pemeriksaan ukuran respons. |
| NFR-06 Maintainability | Aturan domain terpisah dari handler; migrasi dan dependensi berversi; cara membangun lingkungan baru terdokumentasi. | Pengembang dapat mengulang setup dari repo dan konfigurasi yang tersedia. |
| NFR-07 Accessibility | Seluruh tindakan utama dapat dilakukan dengan keyboard; field/pesan error memiliki nama yang dapat dikenali teknologi bantu. | Pengujian fungsional keyboard dan pembaca layar, tanpa menetapkan desain visual. |
| NFR-08 Data privacy | Tidak ada pembacaan anonim, daftar kontak publik, atau data nyata di demo tanpa izin. | Uji endpoint, review data seed dan akses backup. |
| NFR-09 Backup and recovery | Usulan RPO 24 jam saat pilot aktif dan RTO satu hari kerja, bergantung operator; bukan layanan otomatis penyedia. | Pemulihan SQL, objek, relasi, dan akses akun pada lingkungan uji. |
| NFR-10 Deployment | Alur internal dan eksternal berhasil pada URL daring dengan plan gratis yang memenuhi syarat. | Smoke test, snapshot plan/kuota, dan tidak ada add-on wajib berbayar. |

### 17.1 Pencadangan dan pemulihan
Operator membuat ekspor sebelum migrasi dan setiap hari pilot aktif, menyimpan tiga salinan harian serta satu salinan mingguan terenkripsi pada media yang sudah tersedia. Jumlah retensi ini merupakan usulan untuk data uji; retensi data nyata harus disepakati. Cadangan mencakup schema/migrations, data domain, manifest object key, serta byte foto yang dibutuhkan. Backup database saja tidak memulihkan isi Storage [S15].

Pemulihan diuji pada lingkungan terpisah: pulihkan schema dan data, unggah objek sesuai manifest, validasi jumlah dan FK, lalu uji login serta baca lampiran. Identitas Auth mengikuti prosedur restore penyedia yang diuji. Bila akun demo perlu dibuat ulang, pemetaan ID Auth terhadap profil dan referensi pelaku harus diperiksa; tidak diasumsikan bahwa password atau sesi ikut pulih hanya dari ekspor tabel domain.

Jika cadangan tidak dapat dipulihkan beserta akses identitas dan objeknya, NFR-09 belum lulus. Recovery tidak boleh menghapus audit untuk membuat jumlah data terlihat cocok. Pemilik proses backup dan lokasi penyimpanan adalah [NEEDS CLARIFICATION] sebelum memakai data nyata.

## 18. Error Handling

| Error | Condition | System response |
| --- | --- | --- |
| INVALID_INPUT / 422 | Field atau relasi input tidak memenuhi aturan. | Kembalikan field_errors; tidak ada commit parsial; pertahankan data yang sedang diisi di sesi interaksi tanpa menyatakannya tersimpan. |
| MALFORMED_REQUEST / 400 | JSON atau struktur request tidak dapat diproses. | Pesan request tidak valid dan request_id. |
| UNAUTHENTICATED / 401 | Sesi hilang, kedaluwarsa, atau tidak sah. | Minta autentikasi ulang; jangan mengirim data resource. |
| INVALID_CREDENTIALS / 401 | Email/password tidak cocok. | Pesan umum tanpa mengungkap keberadaan email; rate limit tetap berjalan. |
| FORBIDDEN / 403 | Aktor mengenal objek tetapi tidak berhak melakukan tindakan. | Tolak operasi; audit percobaan yang relevan. |
| NOT_FOUND / 404 | Resource tidak ada atau di luar scope akses. | Respons seragam agar keberadaan laporan lain tidak bocor. |
| CONFLICT / 409 | Versi lama, assignment ganda, status ilegal, atau key sama berbeda payload. | Tidak menimpa keputusan baru; berikan instruksi memuat ulang kondisi terkini yang berizin. |
| FILE_TOO_LARGE / 413 | Ukuran melebihi batas aplikasi atau host. | Tolak file, jangan memblokir laporan tanpa foto; hapus objek yatim sesuai prosedur. |
| UNSUPPORTED_MEDIA / 415 | Jenis atau isi berkas tidak didukung. | Jangan mengaitkan lampiran; simpan alasan aman. |
| RATE_LIMITED / 429 | Batas permintaan pengguna terlampaui. | Berikan retry_after; tidak menyarankan mencoba berulang tanpa batas. |
| QUOTA_REACHED / 409 | Reservasi upload melewati guardrail aplikasi. | Hentikan intent baru; izinkan proses teks bila layanan lain tersedia; beri informasi ke admin. |
| DEPENDENCY_UNAVAILABLE / 503 | Database, Auth, Storage, atau plan penyedia tidak tersedia. | Pesan gangguan; tidak ada klaim sukses; retry terbatas dengan backoff. |
| NETWORK_UNCERTAIN | Client kehilangan respons dan hasil commit belum diketahui. | Gunakan key sama saat retry; periksa hasil berdasarkan data server; jangan membuat key baru otomatis. |
| INTERNAL_ERROR / 500 | Kesalahan tak terduga. | Pesan umum dan request_id; log teknis tanpa rahasia; jangan tampilkan stack trace publik. |

Kegagalan Auth provisioning dan object storage adalah operasi lintas layanan, sehingga tidak dapat disamakan dengan transaksi SQL tunggal. Akun belum lengkap tetap ditolak; objek sementara diberi status dan dibersihkan. Bila server sudah commit tetapi respons hilang, replay idempotensi mengembalikan hasil yang telah tersimpan setelah otorisasi ulang.

## 19. Notification Requirements
Notifikasi merupakan fitur SHOULD pada Versi 1. Kanal yang dibangun hanya in-app, dengan data tersimpan dalam PostgreSQL. Tidak ada email, SMS, WhatsApp, Telegram, atau push sebagai syarat penerimaan. MVP tetap dapat dipakai melalui daftar dan timeline tanpa modul notifikasi.

| Jenis | Trigger | Recipient | Channel | Content/data |
| --- | --- | --- | --- | --- |
| INFORMATION_REQUIRED | Koordinator meminta kelengkapan. | Pelapor pemilik. | In-app | Nomor laporan, permintaan aman, waktu, ID ticket. |
| ASSIGNMENT_CREATED | Assignment internal dibuat. | Teknisi baru. | In-app | Nomor laporan, lokasi ringkas, prioritas bila ada. |
| ASSIGNMENT_CHANGED | Penugasan dialihkan. | Teknisi lama/baru bila internal; pelapor menerima ringkasan aman. | In-app | Perubahan tanggung jawab tanpa kontak vendor; teknisi lama tidak mendapat akses baru. |
| WORK_WAITING | Pekerjaan masuk WAITING. | Pelapor dan koordinator selain aktor. | In-app | Alasan kategori yang aman; tidak menyertakan catatan INTERNAL. |
| RESOLUTION_SUBMITTED | Hasil masuk RESOLVED. | Koordinator aktif selain pencatat. | In-app | Permintaan pemeriksaan; jika tidak ada koordinator lain, antrean verifikasi tetap tersedia. |
| RESOLUTION_RETURNED | Hasil dikembalikan. | Teknisi aktif untuk internal; koordinator terkait untuk eksternal. | In-app | Nomor laporan dan kebutuhan pengerjaan ulang. |
| TICKET_CLOSED | Hasil diterima dan ticket CLOSED. | Pelapor; teknisi internal terkait. | In-app | Status akhir dan ringkasan pemeriksaan yang boleh dilihat. |
| TICKET_TERMINATED | Ticket ditolak atau dibatalkan. | Pelapor dan teknisi yang assignment-nya diakhiri bila relevan. | In-app | Keputusan dan alasan aman; tidak disebut sebagai perbaikan berhasil. |

Notifikasi tidak dikirim kepada akun nonaktif dan tidak memerlukan notifikasi kepada aktor yang baru melakukan tindakan sendiri. Notification event dibuat bersama commit bisnis; actor/ticket references tidak memberi izin baca secara otomatis. Pembacaan dapat dilakukan ketika pengguna meminta pembaruan atau selesai melakukan tindakan; tidak ada polling per detik. Indikator overdue bukan notifikasi terjadwal dalam scope ini.

## 20. Audit & Logging

| Event | Actor | Timestamp | Data yang dicatat | Tujuan |
| --- | --- | --- | --- | --- |
| Login/logout berhasil atau ditolak | Akun terverifikasi atau identifier terhash. | Waktu server/provider. | Hasil, request_id, alasan umum; tidak mencatat password/token. | Investigasi akses. |
| Akun/role/status diubah | Admin. | created_at audit. | Target, field akses sebelum/sesudah, alasan. | Menelusuri pemberian/pencabutan izin. |
| Master dikoreksi/dinonaktifkan | Admin. | created_at audit. | Entity ID dan perubahan minimum. | Menjaga konteks referensi. |
| Laporan dibuat/dilengkapi/ditriage | Pelapor atau koordinator. | Waktu server. | Ticket, perubahan relevan, keputusan, versi. | Melacak dasar penanganan. |
| Assignment dibuat/diganti | Koordinator. | assigned_at/ended_at. | Assignment lama/baru, pelaksana, alasan, request_id. | Serah terima dan tanggung jawab. |
| Pekerjaan/resolusi dicatat | Teknisi atau koordinator. | occurred_at dan recorded_at. | Induk assignment, pelaksana snapshot, pencatat. | Membedakan fakta lapangan dari waktu input. |
| Hasil diverifikasi | Koordinator. | verified_at/recorded_at. | Resolution ID, keputusan, dasar pemeriksaan. | Membuktikan alasan penutupan. |
| Upload ditolak/cleanup | Pengunggah atau admin pemeliharaan. | Waktu server. | ID objek/intent, ukuran, hasil; tanpa URL bertanda tangan. | Keamanan dan pengendalian storage. |

Histori bisnis disimpan pada ticket_status_histories, assignment, resolusi, dan verifikasi. Activity log menghubungkan perubahan administratif serta perubahan nonstatus melalui request_id. Log runtime aplikasi terpisah dari histori bisnis; log hosting yang berumur singkat tidak menjadi satu-satunya bukti audit.

Append-only berlaku pada akun aplikasi dan alur pengguna, bukan klaim bahwa pemilik database mustahil mengubah data. Hak SQL runtime terhadap histori dibatasi, akses administrator hosting dibatasi, dan cadangan memberi alat pemulihan. Usulan retensi log teknis 7 hari, idempotency 24 jam, rate buckets maksimal 48 jam; histori bisnis mengikuti masa pilot dan keputusan retensi. Penghapusan data nyata harus disetujui, bukan otomatis dilakukan demi kuota.

Catatan operasional yang dikoreksi tetap dipertahankan dan dihubungkan dengan catatan koreksi baru. Untuk kejadian yang belum memiliki identitas sah, log tidak mengarang actor_id. Audit administratif admin tidak mengungkapkan isi seluruh laporan teknis secara otomatis.

## 21. Analytics & Monitoring

| Metric | Definisi | Pemakai / tindak lanjut |
| --- | --- | --- |
| Antrean pemeriksaan | Jumlah SUBMITTED dan NEED_INFORMATION, ditampilkan terpisah. | Koordinator menentukan laporan yang memerlukan tindakan. |
| Belum ditugaskan | Jumlah TRIAGED. | Koordinator menyelesaikan penugasan. |
| Pekerjaan berlangsung | Jumlah ASSIGNED, IN_PROGRESS, WAITING, RESOLVED per status. | Pemantauan operasional; RESOLVED belum dianggap selesai. |
| Beban teknisi | Jumlah assignment internal ACTIVE per teknisi. | Informasi distribusi tugas, bukan skor kemampuan/produktivitas. |
| Selesai terverifikasi | Jumlah CLOSED berdasarkan closed_at dalam periode. | Koordinator memeriksa keluaran layanan. |
| Durasi hingga triage | first_triaged_at dikurangi submitted_at untuk laporan yang valid ditriage. | Mengukur sampai penerimaan triage; bukan semua respons awal. |
| Durasi penyelesaian | closed_at dikurangi submitted_at pada CLOSED dengan waktu sah. | Rata-rata/median bila jumlah data mencukupi; nilai null bila tidak tersedia. |
| Overdue [Versi 1] | Nonterminal dengan due_at terisi dan now > due_at. | Koordinator memeriksa tindak lanjut; tidak mengubah status otomatis. |
| Kegagalan teknis | Jumlah 5xx, 409, dan 429 serta durasi endpoint. | Pengembang menelusuri gangguan lewat request_id. |
| Pemakaian layanan | Ukuran data dan objek, jumlah intent yatim, compute/transfer dari dashboard penyedia. | Operator mengevaluasi kuota sebelum layanan berhenti. |

Tidak ada pelacakan pemasaran, fingerprinting pengguna, atau pengumpulan aktivitas di luar kebutuhan operasional. Metrik teknis minimal tersedia melalui log dan pemeriksaan operator. Tidak ada ketergantungan pada layanan observability berbayar. Query analitik membaca data yang sudah ada, dengan periode dan pagination dibatasi; hindari refresh agregat yang tidak diperlukan.

## 22. Testing Requirements

| Lapisan uji | Cakupan wajib | Contoh |
| --- | --- | --- |
| Unit dan business logic | Seluruh transisi, izin, validasi assignment, penundaan, dan aturan target. | Teknisi lama gagal menulis; WAITING tidak menutup waktu target. |
| Integration/database | Transaksi, FK, unique index, rollback, idempotency, dan konflik paralel. | Dua assignment bersamaan; kegagalan setelah penyimpanan verifikasi. |
| API | Kontrak request/response, status HTTP, pagination, error, dan metode yang dibatasi. | Aksi START dari SUBMITTED ditolak; page_size berlebih menghasilkan 422. |
| Authentication | Login, refresh, perubahan sandi awal, logout, akun nonaktif, provisioning parsial. | Auth user ada tetapi profil belum ada tidak mendapat akses domain. |
| Authorization | Matriks role x objek x status; lampiran dan agregat ikut diuji. | Reporter A mencoba foto milik B; admin mencoba menutup ticket. |
| Security | CSRF, teks berbahaya, kebocoran key, validasi isi foto, dan rate limit. | Berkas HTML berganti ekstensi JPEG tidak diterima. |
| Performance | Data uji 1.000 ticket dan 10 pengguna bersamaan; API p95 dan error rate. | Daftar dengan filter status dan pagination; cold start dicatat terpisah. |
| End-to-end | Alur internal dan eksternal, pergantian, penundaan, hasil dikembalikan, penutupan. | Empat akun berbeda menyelesaikan kasus tanpa memanipulasi database. |
| Deployment/recovery | Smoke test URL daring dan pemulihan cadangan. | Login sampai CLOSED pada hosting gratis; foto pulih dan tetap privat. |

### 22.1 Skenario prioritas

| Test ID | Requirement | Skenario | Hasil yang diharapkan |
| --- | --- | --- | --- |
| TC-01 | FR-001/002 | Akun aktif, nonaktif, dan profil belum siap login. | Hanya akun siap mendapat akses; role tidak dapat dipalsukan. |
| TC-02 | FR-004 | Pengiriman laporan tanpa foto/kode aset dengan lokasi sah. | 201 SUBMITTED; ID dan histori tercipta. |
| TC-03 | FR-004/017 | Dua pengiriman key sama setelah respons pertama terputus. | Satu ticket dan satu kaitan lampiran. |
| TC-04 | FR-005/006 | Minta informasi, lengkapi, kemudian terima triage. | NEED_INFORMATION -> SUBMITTED -> TRIAGED; jejak lengkap. |
| TC-05 | FR-007/008 | Assign internal valid dan vendor tanpa personel. | Keduanya sah secara terpisah; masing-masing satu ACTIVE. |
| TC-06 | FR-009 | Ganti teknisi A ke B lalu A mencoba work log. | A ditolak; histori A masih tersedia terbatas. |
| TC-07 | FR-007/009 | Dua koordinator mengubah assignment pada versi sama. | Satu commit; lainnya 409; tidak ada dua ACTIVE. |
| TC-08 | FR-009/011 | Alihkan internal ke vendor dan catat pekerjaan belakangan. | Ticket/tenggat tidak diulang; pelaksana dan pencatat berbeda. |
| TC-09 | FR-010/012 | Masuk WAITING lalu mencoba mengajukan hasil tanpa RESUME. | Ditolak; setelah RESUME dapat mengajukan. |
| TC-10 | FR-012/013 | Hasil dikembalikan lalu diajukan kembali. | Resolusi lama RETURNED; resolusi baru PENDING; histori tidak ditimpa. |
| TC-11 | FR-013 | Terima hasil dan hentikan transaksi secara simulasi di tengahnya. | Rollback seluruh perubahan; tidak ada CLOSED tanpa keputusan. |
| TC-12 | FR-014 | Pelapor membatalkan setelah sudah ASSIGNED. | 403/409 sesuai kondisi; koordinator dapat membatalkan dengan alasan. |
| TC-13 | FR-015/016/017 | Reporter mengganti ID detail, komentar, dan attachment. | Tidak mendapat data lain atau catatan internal. |
| TC-14 | FR-017 | Foto terlalu besar, signature salah, URL kadaluarsa, dan kuota terisi. | Ditolak aman; ticket teks tetap dapat digunakan bila DB tersedia. |
| TC-15 | FR-017 | Hak assignment berubah di antara upload dan pengaitan. | Pengaitan ditolak; objek tersisa masuk cleanup. |
| TC-16 | FR-003 | Nonaktifkan teknisi yang masih aktif ditugaskan. | Ditolak sampai pekerjaan dialihkan; data historis tidak dihapus. |
| TC-17 | FR-018 | Periksa audit setelah seluruh alur. | Actor, waktu, alasan, request_id ada; password/token tidak ada. |
| TC-18 | FR-019 | Retry event dan coba baca notifikasi orang lain. | Tidak ganda; akses lintas penerima ditolak. |
| TC-19 | FR-020/021 | WAITING melewati due_at; rule global kemudian diubah. | Overdue muncul; due_at ticket lama tetap; tidak dihitung sebagai selesai. |
| TC-20 | FR-022 | Duplikat menuju ticket sendiri atau objek berantai. | Ditolak; duplikat sah tidak membuka izin reporter lain. |
| TC-21 | NFR-09 | Pulihkan SQL, foto, manifest, dan identitas demo. | Relasi dan pembacaan foto/login dapat diuji; celah pemulihan dicatat. |
| TC-22 | NFR-10 | Jalankan dua jalur end-to-end pada plan gratis. | Tidak ada langkah yang meminta aktivasi layanan berbayar. |

Seluruh uji kritis akses, assignment paralel, verifikasi, file privat, dan rollback harus lulus sebelum rilis. Target coverage modul aturan domain setidaknya 80% sebagai usulan ukuran bantu; coverage tinggi tidak menggantikan skenario kritis. Pengujian beban dijalankan lokal atau lingkungan berizin dengan intensitas yang tidak melanggar batas penyedia.

Data uji harus mencakup dua pelapor, dua teknisi internal, dua koordinator untuk konflik, satu admin, dua vendor, personel eksternal, serta kasus nama personel belum diketahui. Uji penerimaan pengguna mengikuti target Bagian 3; hasil dicatat sebagai observasi terbatas, bukan generalisasi seluruh kampus.

## 23. Acceptance Criteria
Setiap fitur MUST memiliki kriteria Given-When-Then berikut. Detail uji tambahan mengacu pada Bagian 22. Kriteria Versi 1 hanya menjadi syarat penerimaan setelah fitur terkait dimasukkan ke rilis.

### AC-001 - F-001

**Given:** Akun pelapor aktif dan akun nonaktif tersedia.

**When:** Keduanya mencoba login dan mengakses endpoint.

**Then:** Hanya akun aktif dengan profil sah dapat membaca data; perubahan role kiriman client diabaikan/ditolak.

### AC-002 - F-002

**Given:** Vendor dan teknisi telah dipakai dalam histori.

**When:** Admin menonaktifkan referensi setelah tidak ada tugas aktif.

**Then:** Referensi tidak dapat dipakai assignment baru, tetapi ticket/riwayat lama tetap terbaca tanpa relasi putus.

### AC-003 - F-003

**Given:** Pelapor mempunyai lokasi sah tanpa mengetahui kode aset.

**When:** Laporan tanpa foto dikirim dua kali dengan Idempotency-Key sama.

**Then:** Hanya satu ticket SUBMITTED tercipta beserta satu nomor dan histori awal.

### AC-004 - F-004

**Given:** Ticket SUBMITTED membutuhkan informasi tambahan.

**When:** Koordinator meminta informasi, pemilik melengkapi, lalu koordinator menerima.

**Then:** Status melewati NEED_INFORMATION dan SUBMITTED sebelum TRIAGED; kategori/prioritas ditetapkan koordinator.

### AC-005 - F-005

**Given:** Ticket sedang ditangani teknisi internal A.

**When:** Koordinator menggantinya ke vendor tanpa nama personel.

**Then:** Assignment A diakhiri, satu assignment eksternal aktif dibuat, waktu layanan tetap, dan A tidak dapat menulis lagi.

### AC-006 - F-006

**Given:** Assignment eksternal aktif dan pekerjaan telah dilakukan.

**When:** Koordinator mencatat progres dan alasan menunggu.

**Then:** Sistem menyimpan identitas vendor sebagai pelaksana, koordinator sebagai pencatat, dua waktu, serta WAITING.

### AC-007 - F-007

**Given:** Ticket IN_PROGRESS dengan hasil uji fungsi yang memadai.

**When:** Pelaksana mengajukan hasil tanpa foto tetapi memberi alasan.

**Then:** Resolusi PENDING tercipta dan status RESOLVED; ticket belum CLOSED.

### AC-008 - F-008

**Given:** Resolusi PENDING telah diajukan.

**When:** Koordinator mengembalikan hasil, pekerjaan diperbaiki, hasil baru diajukan lalu diterima.

**Then:** Resolusi lama tetap RETURNED; hasil baru ACCEPTED; ticket CLOSED dan assignment selesai dalam satu transaksi.

### AC-009 - F-009

**Given:** Dua pelapor memiliki ticket berbeda dengan catatan INTERNAL.

**When:** Pelapor A mencari, membaca timeline, dan mencoba ID milik B.

**Then:** A hanya memperoleh data miliknya yang diizinkan; total pencarian, komentar, dan lampiran tidak bocor.

### AC-010 - F-010

**Given:** Intent unggah sah tersedia dan kapasitas masih cukup.

**When:** Foto valid selesai diunggah langsung, dikonfirmasi, lalu dihubungkan ke catatan.

**Then:** Berkas hanya dapat dibaca setelah LINKED melalui akses berizin; file palsu/berlebih ditolak tanpa menghilangkan ticket.

### AC-011 - F-011

**Given:** Ticket masih TRIAGED dan belum ditugaskan.

**When:** Pelapor pemilik membatalkan dengan alasan.

**Then:** Ticket CANCELLED tetap tercatat; tidak dimasukkan ke jumlah perbaikan selesai.

### AC-012 - F-012 [V1]

**Given:** Notifikasi diaktifkan dan satu event penugasan berhasil.

**When:** Operasi dicoba ulang dengan key yang sama.

**Then:** Penerima mendapat satu notifikasi aman; akun lain tidak dapat menandainya terbaca.

### AC-013 - F-013 [V1]

**Given:** Data uji berisi CLOSED, REJECTED, CANCELLED, dan assignment aktif.

**When:** Koordinator meminta ringkasan serta riwayat fasilitas.

**Then:** Nilai sesuai data sumber dan periode; penolakan/pembatalan tidak dianggap perbaikan.

### AC-014 - F-014 [V1]

**Given:** Ticket mempunyai snapshot due_at dan sedang WAITING.

**When:** Waktu melewati due_at dan rule global berubah.

**Then:** Indikator overdue muncul saat dibaca tanpa cron, sedangkan due_at ticket tidak berubah.

### AC-015 - F-015 [V1]

**Given:** Dua laporan tentang masalah yang sama tersedia.

**When:** Koordinator menandai salah satunya sebagai duplikat dari laporan utama sah.

**Then:** Sumber menjadi REJECTED dengan rujukan; pelapor sumber tidak otomatis memperoleh akses ke detail utama.

### AC-016 - Lintas fitur

**Given:** Dua koordinator menggunakan expected_version yang sama.

**When:** Keduanya menugaskan pelaksana berbeda secara bersamaan.

**Then:** Satu tindakan berhasil; yang lain 409; tidak ada assignment utama ganda.

### AC-017 - Deployment

**Given:** Akun demo dan data fiktif tersedia di layanan gratis yang memenuhi syarat.

**When:** Alur internal dan eksternal dijalankan dari URL internet.

**Then:** Keduanya mencapai CLOSED tanpa biaya layanan wajib; batas penyedia dan prosedur gangguan terdokumentasi.

## 24. MVP Scope

### 24.1 MVP
MVP mencakup F-001 sampai F-011 dan FR-001 sampai FR-018: akun/role, master data minimum, pelaporan dengan foto opsional, kelengkapan/triage, penugasan internal dan vendor, pergantian, log pekerjaan, penundaan, pengajuan hasil, verifikasi, pembatalan, komentar, pencarian/status dasar/pagination, serta histori yang terlindungi.

MVP harus mendukung satu alur lengkap ketika teknisi internal diganti vendor. Satu assignment utama aktif, satu pengajuan hasil PENDING, dan keputusan koordinator merupakan batas yang disengaja. Rekam kejadian, bukan membangun workflow designer atau sistem pengadaan.

Keamanan, pengujian transaksi, lampiran privat, dokumentasi API, backup yang diuji, dan deployment adalah kualitas wajib, bukan fitur yang boleh ditunda dengan label SHOULD. Akun vendor tidak diperlukan; akun demo dibuat melalui admin. Target jadwal MVP mengikuti usulan proposal pada akhir minggu keenam dengan asumsi waktu yang tersedia.

### 24.2 Post-MVP / Versi 1
F-012 sampai F-015: pusat notifikasi in-app, filter lanjutan, ringkasan per role, riwayat fasilitas, snapshot target waktu, indikator overdue, dan rujukan duplikat. Tabel/kolom khusus fitur ini ditambahkan melalui migrasi Versi 1, tidak menjadi dependensi tersembunyi untuk menutup ticket pada MVP.

### 24.3 Out of scope
Tidak ada AI/ML/CV, sensor IoT, diagnosis otomatis, marketplace teknisi, tender/kontrak pengadaan, pembayaran, akuntansi, stok suku cadang, penjadwalan perawatan berkala, multi-kampus, beberapa tim aktif bersamaan, portal vendor, aplikasi seluler native, percakapan real-time, atau notifikasi WhatsApp/SMS. Tidak ada janji uptime produksi atau respons darurat dari aplikasi.

Pendaftaran publik, integrasi SSO, dan pemulihan email massal tidak dibangun sebelum jalur identitas serta sumber biaya operasional disepakati. Ini bukan pengurangan keamanan; pilot nyata tidak dibuka dengan menonaktifkan verifikasi identitas hanya agar tampak gratis.

## 25. Development Roadmap

Rencana dasar mengikuti proposal: satu pengembang, 12 minggu, sekitar 20 jam efektif per minggu. Angka ini asumsi perencanaan yang belum menjadi konfirmasi kapasitas pengguna. Pengujian dilakukan pada setiap fase; fase Testing memusatkan pengujian terpadu dan penerimaan, bukan pertama kali aplikasi diuji.

| Phase / waktu | Task | Dependency | Output | Definition of Done |
| --- | --- | --- | --- | --- |
| Phase 1 - Foundation; Minggu 1-3 | Validasi unit/role; putuskan identitas demo; repository; migrasi dasar; Auth; master; deploy awal kosong. | Scope dan akses layanan. | Fondasi dan catatan keputusan; lingkungan dapat diulang. | Login empat role, master sah, secret tidak bocor, dan URL demo dapat diakses. |
| Phase 2 - Core System; Minggu 4-5 | Pelaporan, kelengkapan, triage, assignment internal/eksternal, concurrency, foto privat. | Foundation serta model state. | Alur dari laporan sampai penanggung jawab; test transaksi. | Tidak ada akses lintas pelapor atau assignment aktif ganda; upload validasi lulus. |
| Phase 3 - Main Features; Minggu 6 | Work log, WAITING, resolusi, verifikasi, pembatalan, timeline; dua skenario E2E MVP. | Core System. | MVP lengkap pada URL demo. | Dua jalur mencapai CLOSED; hasil dikembalikan dan pengalihan vendor lulus. |
| Phase 4 - Supporting Features; Minggu 7-8 | Notifikasi, dashboard, filter, riwayat fasilitas, target waktu, duplikat sesuai prioritas. | MVP stabil; definisi metrik disetujui. | Versi 1 kandidat. | Fitur SHOULD tidak merusak alur inti dan seluruh skenario V1 terkait lulus. |
| Phase 5 - Testing; Minggu 9-10 | Regresi, keamanan, beban kecil, uji penerimaan terbatas, dan restore. | Kandidat rilis dan data uji. | Laporan hasil, perbaikan, dan catatan batasan. | Tidak ada bug kritis/tinggi; target penerimaan dan hasil performance tercatat. |
| Phase 6 - Deployment; Minggu 11-12 | Hardening konfigurasi, ulang cek free tier, smoke test, runbook, panduan, buffer perbaikan. | Uji kritis lulus dan rencana backup. | Paket rilis daring dan dokumentasi. | Semua item Definition of Done terpenuhi; biaya wajib tetap Rp0 dalam skenario demo. |

Jika waktu efektif lebih sedikit atau wawancara tertunda, fitur SHOULD ditunda lebih dahulu. Keamanan, verifikasi, konsistensi assignment, dan pengujian rollback tidak dikorbankan untuk mengejar jumlah fitur. Pembuktian deployment dilakukan sejak Foundation agar kendala free tier tidak baru ditemukan di minggu terakhir.

### 25.1 Urutan deployment dan pemeliharaan
Siapkan akun layanan gratis -> pisahkan environment dan secret -> buat database/schema serta role runtime -> konfigurasi Auth dan akun demo -> buat bucket privat -> jalankan migrasi/seed -> deploy Next.js -> set alamat Auth/Origin yang diizinkan -> smoke test dua jalur -> simpan versi rilis dan cadangan -> pantau penggunaan.

Sebelum demonstrasi, operator mengecek apakah project Supabase masih aktif, alur login bekerja, kuota cukup, dan data demo sesuai. Tidak ada pekerjaan yang dianggap dapat terus berjalan setelah respons fungsi selesai. Bila provider tidak tersedia, aplikasi melaporkan gangguan; demonstrasi lokal merupakan cadangan pembelajaran, bukan pengganti syarat deployment daring.

Rollback aplikasi hanya menggunakan versi yang kompatibel dengan schema. Migrasi menggunakan pendekatan bertahap yang menjaga field lama sampai versi baru stabil. Pengembalian database ke cadangan adalah tindakan berisiko kehilangan perubahan setelah backup dan harus melalui prosedur tersendiri.

## 26. Definition of Done

Checklist berlaku untuk setiap rilis; butir Versi 1 hanya diwajibkan ketika fiturnya diaktifkan.

| Checklist | Bukti selesai |
| --- | --- |
| [ ] Requirement | Fitur dan FR rilis dipetakan ke acceptance criteria; perubahan scope tercatat. |
| [ ] Business logic | Seluruh transisi serta pengecualian diimplementasikan; tidak ada PATCH status bebas. |
| [ ] Database | Migrasi, FK, unique/partial index, dan row-lock/version telah diuji; tidak ada relasi putus. |
| [ ] API | Kontrak endpoint, kode status, pagination, idempotency, dan batas request konsisten. |
| [ ] Validation | Validasi input, referensi, file, waktu, serta reason wajib diuji di server. |
| [ ] Security | RBAC/objek, CSRF, sesi, bucket privat, rate limit, dan penanganan secret lulus uji kritis. |
| [ ] History | Perubahan kritis dan pergantian tercatat; pelaksana berbeda dari pencatat bila eksternal. |
| [ ] Testing | Unit/integrasi/API/E2E dan skenario kegagalan lulus; bug kritis/tinggi tertutup. |
| [ ] Documentation | PRD, ERD, kontrak API, setup, data seed, hasil uji, dan runbook tersedia. |
| [ ] Recovery | Cadangan SQL/objek/identitas demo telah diuji pada lingkungan terpisah. |
| [ ] Deployment | URL daring berhasil menjalankan alur lengkap; plan gratis dan batasnya dicatat. |
| [ ] Acceptance | Pemilik scope meninjau hasil dan Open Questions yang menghalangi pilot telah diputuskan. |

Checklist ini adalah kriteria yang harus dipenuhi saat pengembangan; penyusunan PRD tidak berarti aplikasi atau pengujiannya sudah selesai.

## 27. Risks & Mitigation

| Risk | Impact | Probability | Mitigation |
| --- | --- | --- | --- |
| Proses nyata berbeda | Tinggi: alur tidak dipakai. | Sedang | Wawancara unit; validasi kewenangan dan definisi selesai sebelum coding. |
| Scope berubah menjadi ERP | Tinggi: MVP terlambat. | Tinggi | Kunci out of scope; perubahan baru harus mempunyai manfaat dan perkiraan biaya/waktu. |
| Waktu efektif kurang | Tinggi: kualitas berkurang. | Sedang | Tunda SHOULD; pertahankan keamanan dan jalur internal/eksternal. |
| Free tier berubah atau dijeda | Tinggi: demo tidak tersedia. | Sedang | Cek kondisi provider, simpan ekspor, batasi kuota; jangan menganggap trial sebagai gratis permanen. |
| Vercel Hobby tidak cocok penggunaan resmi | Tinggi: hosting tidak sesuai syarat. | Sedang, bergantung penggunaan | Pisahkan demo pribadi dari layanan institusi; tinjau izin hosting sebelum data nyata. |
| Auth membutuhkan email produksi | Tinggi: aktivasi/pemulihan gagal. | Tinggi bila membuka pendaftaran tanpa rencana | Akun demo terkendali; putuskan SMTP institusi atau metode lain sebelum pilot publik. |
| Koneksi database habis | Sedang: error/latensi. | Sedang | Pooler, pool runtime kecil, query pendek, dan uji concurrency. |
| Perubahan bersamaan merusak assignment | Tinggi: penanggung jawab ganda. | Sedang | Row lock, version, partial unique index, idempotency, dan uji paralel. |
| Upload melewati batas atau yatim | Sedang: storage penuh. | Tinggi tanpa guardrail | Direct upload, reservasi kapasitas, validasi, cleanup bertahap, tanpa menghapus LINKED otomatis. |
| Akses ID/file salah | Tinggi: kebocoran data. | Sedang | Scope per objek di API dan URL file; uji lintas role/pemilik. |
| Koordinator terlambat mencatat vendor | Sedang: status tidak mutakhir. | Sedang | Bedakan occurred_at/recorded_at dan tampilkan waktu catatan; SOP tindak lanjut unit. |
| Verifikasi hanya formalitas | Tinggi: CLOSED tidak bermakna. | Sedang | Wajib catatan uji fungsi; dua aksi berbeda untuk pencatatan vendor dan pemeriksaan. |
| Backup tidak lengkap | Tinggi: data atau foto hilang. | Sedang | Backup objek terpisah, manifest, uji restore dan pemetaan identitas. |
| Migrasi hosting tidak kompatibel | Sedang: perlu perubahan teknis. | Sedang | Modul domain portable; buktikan Auth, SQL, dan gambar pada alternatif sebelum beralih. |

Probability merupakan penilaian perencanaan kualitatif, bukan hasil statistik. Pemilik risiko awal adalah pengembang untuk aspek teknis dan koordinator unit untuk proses serta data. Nama penanggung jawab operasional masih [NEEDS CLARIFICATION].

## 28. Future Development

| Current scope | Future scope | Syarat sebelum ditambahkan |
| --- | --- | --- |
| Satu assignment utama aktif | Beberapa tim/teknisi aktif per ticket | Ada kebutuhan koordinasi paralel dan definisi tanggung jawab/penutupan tiap tim. |
| Vendor tanpa login | Portal vendor dengan akun organisasi/personel | Mitra bersedia menggunakan sistem; kebijakan akses dan onboarding disepakati. |
| Ticket CLOSED terminal | Permohonan reopen dengan persetujuan | Ada definisi masalah sama, batas waktu, pengaruh metrik, dan histori yang tidak ditimpa. |
| Pemeliharaan berdasarkan laporan | Preventive maintenance terjadwal | Data aset, jadwal, dan penanggung jawab sudah tersedia; biaya scheduler ditinjau. |
| Notifikasi in-app | Email atau kanal pesan eksternal | Sumber biaya/domain/kuota, persetujuan penerima, serta kebutuhan terukur. |
| Satu unit kampus | Multi-unit atau multi-kampus | Pemisahan tenant, akses data, dan tata kelola ditetapkan. |
| Riwayat dan ringkasan dasar | QR aset, ekspor, serta evaluasi layanan lebih rinci | Ada pengguna yang memerlukan; privasi ekspor dan beban query telah diuji. |

Fitur masa depan tidak dimasukkan ke dependensi MVP. AI/ML tetap di luar arah proyek yang telah disepakati. Integrasi baru memerlukan penilaian kebutuhan, risiko, dan anggaran; tidak ditambahkan hanya untuk meningkatkan kesan kompleks.

Addendum draft untuk kesiapan ruang, booking/peminjaman, dan helpdesk pembelajaran tersedia pada [PRD Campus Learning Services](./PRD_CAMPUS_LEARNING_SERVICES.md). Addendum tersebut belum menjadi baseline implementasi sampai keputusan produk di dalamnya disetujui.

## PRD Consistency Check

| Check | Status | Catatan |
| --- | --- | --- |
| Problem <-> Solution | Konsisten | Masalah ketertelusuran dijawab oleh ticket, assignment historis, pekerjaan, dan verifikasi. |
| User <-> Features | Konsisten | Empat peran; vendor/personel eksternal bukan akun tambahan. |
| Features <-> Requirements | Konsisten | F-001..F-015 dipetakan ke FR-001..FR-022 dan AC-001..AC-015. |
| Requirements <-> Business Rules | Konsisten | Status, assignment, izin, hasil, dan penutupan mengikuti BR yang sama. |
| Requirements <-> Database | Konsisten | Setiap entity memiliki pemakai FR; tabel teknis mendukung keamanan/retry. |
| Requirements <-> API | Konsisten | Setiap operasi pengguna mempunyai kontrak endpoint; backup operator bukan endpoint file besar. |
| Roles <-> Permissions | Konsisten | Admin tidak otomatis mengoperasikan ticket; teknisi menulis hanya pada assignment aktif. |
| Database <-> Architecture | Konsisten | Domain privat lewat API; transaksi SQL satu koneksi; byte foto terpisah. |
| MVP Feasibility | Bersyarat | Ruang lingkup dibatasi; asumsi 12 minggu/20 jam perlu dikonfirmasi. |
| Security | Terspesifikasi, belum diuji | Kriteria tersedia; kelulusan baru dapat dinyatakan setelah implementasi/pengujian. |
| Deployment Feasibility | Bersyarat | Rp0 untuk demo yang memenuhi syarat/kuota; hosting institusi dan identitas nyata belum diputuskan. |

Pemeriksaan ini memvalidasi konsistensi rancangan, bukan membuktikan bahwa aplikasi sudah berjalan. Tidak ada status pengujian atau deployment yang diklaim selesai.

### Matriks keterlacakan ringkas

| Feature | Functional requirement | Acceptance | Rilis |
| --- | --- | --- | --- |
| F-001 | FR-001, FR-002 | AC-001 | MVP |
| F-002 | FR-003 | AC-002 | MVP |
| F-003 | FR-004 | AC-003 | MVP |
| F-004 | FR-005, FR-006 | AC-004 | MVP |
| F-005 | FR-007, FR-008, FR-009 | AC-005 | MVP |
| F-006 | FR-010, FR-011 | AC-006 | MVP |
| F-007 | FR-012 | AC-007 | MVP |
| F-008 | FR-013 | AC-008 | MVP |
| F-009 | FR-015, FR-016, FR-018 | AC-009 | MVP |
| F-010 | FR-017 | AC-010 | MVP |
| F-011 | FR-014 | AC-011 | MVP |
| F-012 | FR-019 | AC-012 | Versi 1 |
| F-013 | FR-020 | AC-013 | Versi 1 |
| F-014 | FR-021 | AC-014 | Versi 1 |
| F-015 | FR-022 | AC-015 | Versi 1 |

## Referensi

**[P1]** Proposal FixFlow Campus. Dokumen proyek dalam percakapan: Proposal_FixFlow_Campus.docx.

**[S01]** Vercel. Vercel Hobby Plan. Diakses 20 September 2026. https://vercel.com/docs/plans/hobby

**[S02]** Supabase. Pricing and Fees. Diakses 20 September 2026. https://supabase.com/pricing

**[S03]** Supabase. Send emails with custom SMTP. Diakses 20 September 2026. https://supabase.com/docs/guides/auth/auth-smtp

**[S04]** Vercel. Usage and Pricing for Cron Jobs. Diakses 20 September 2026. https://vercel.com/docs/cron-jobs/usage-and-pricing

**[S05]** Vercel. Vercel Functions Limits. Diakses 20 September 2026. https://vercel.com/docs/functions/limitations

**[S06]** Supabase. Connect to your database. Diakses 20 September 2026. https://supabase.com/docs/guides/database/connecting-to-postgres

**[S07]** Supabase. Storage Buckets. Diakses 20 September 2026. https://supabase.com/docs/guides/storage/buckets/fundamentals

**[S08]** OWASP. Authorization Cheat Sheet. Diakses 20 September 2026. https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html

**[S09]** OWASP. File Upload Cheat Sheet. Diakses 20 September 2026. https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html

**[S10]** PostgreSQL. Constraints. Diakses 20 September 2026. https://www.postgresql.org/docs/current/ddl-constraints.html

**[S11]** PostgreSQL. Transactions. Diakses 20 September 2026. https://www.postgresql.org/docs/current/tutorial-transactions.html

**[S12]** Next.js. Route Handlers. Diakses 20 September 2026. https://nextjs.org/docs/app/getting-started/route-handlers

**[S13]** Supabase. User sessions. Diakses 20 September 2026. https://supabase.com/docs/guides/auth/sessions

**[S14]** Supabase. Password security. Diakses 20 September 2026. https://supabase.com/docs/guides/auth/password-security

**[S15]** Supabase. Database Backups. Diakses 20 September 2026. https://supabase.com/docs/guides/platform/backups

**[S16]** Cloudflare. Workers Limits. Diakses 20 September 2026. https://developers.cloudflare.com/workers/platform/limits/

**[S17]** Cloudflare. Next.js on Workers. Diakses 20 September 2026. https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/

## Executive Summary
**Problem:** informasi laporan, penanggung jawab, pergantian teknisi, dan dasar penutupan perlu berada dalam satu proses yang dapat ditelusuri. Kondisi aktual unit yang menjadi lokasi penggunaan masih harus divalidasi.

**Solution:** FixFlow Campus mengelola satu ticket sejak pelaporan, triage, penugasan, pekerjaan, pengajuan hasil, sampai pemeriksaan koordinator. Teknisi internal menggunakan akun; pekerjaan vendor dicatat koordinator dengan identitas pelaksana dan pencatat yang dibedakan.

**Target user:** pelapor, koordinator fasilitas, teknisi internal, dan administrator. Vendor serta personel eksternal merupakan aktor bisnis tanpa wajib login.

**Core features dan MVP:** empat role, data induk, laporan dan foto opsional, kelengkapan/triage, assignment historis, pergantian, log pekerjaan, hasil perbaikan, verifikasi, pembatalan, komentar, pencarian, serta histori. Satu assignment utama aktif menjaga scope tetap realistis. Notifikasi, dashboard, SLA, dan duplikat berada pada Versi 1.

**Tech stack dan architecture:** Next.js/TypeScript dengan REST API, modular monolith, PostgreSQL, Supabase Auth dan Storage. Data domain melewati backend dan transaksi; unggahan menuju bucket privat melalui izin terbatas. Rekomendasi deployment utama adalah Vercel Hobby dan Supabase Free untuk demo pribadi yang memenuhi persyaratan [S01, S02].

**Risiko utama:** perbedaan SOP, kapasitas waktu, pencatatan vendor, integritas perubahan paralel, akses file, aktivasi/pemulihan akun nyata, dan batas free tier. Sasaran Rp0 berlaku selama syarat dan kuota dipenuhi, bukan janji layanan produksi gratis tanpa batas. Luaran berikutnya adalah implementasi bertahap dan bukti pengujian terhadap requirement yang tercatat.

## Open Questions
1. **[NEEDS CLARIFICATION] Unit penggunaan dan kewenangan:** kampus/unit mana yang menjadi lokasi uji, siapa pemilik proses, siapa pemeriksa hasil vendor, serta apa kanal darurat resminya? Keputusan ini memengaruhi master data, SOP, izin data, dan verifikasi.
2. **[NEEDS CLARIFICATION] Identitas pengguna:** apakah tahap awal hanya demonstrasi berakun uji atau melibatkan akun nyata? Untuk akun nyata, jalur aktivasi/pemulihan apa yang diizinkan: SMTP institusi, OAuth yang disetujui, atau prosedur lain yang terverifikasi?
3. **[NEEDS CLARIFICATION] Aturan layanan:** kategori/prioritas, jam layanan, target respons/penyelesaian, dan perlakuan waktu menunggu mana yang benar-benar disetujui? Sebelum diputuskan, nilai SLA hanya konfigurasi uji dan bukan janji operasional.
4. **[NEEDS CLARIFICATION] Lingkup akademik dan waktu:** berapa tenggat serta jam kerja efektif, dan apakah dosen mengizinkan Next.js full-stack atau mewajibkan backend terpisah? Jawaban menentukan roadmap dan kelayakan hosting yang perlu dibuktikan.
5. **[NEEDS CLARIFICATION] Tata kelola dan hosting:** apakah deployment tetap demo pribadi nonkomersial atau akan menjadi layanan resmi; siapa pemilik akun layanan, backup, retensi/penghapusan data, dan penanganan ketika kuota gratis tidak lagi mencukupi?
