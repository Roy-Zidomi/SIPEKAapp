# PRODUCT REQUIREMENTS DOCUMENT
## SIPEKA Campus Learning Services
**Ekspansi layanan kesiapan ruang, booking/peminjaman, dan helpdesk pembelajaran**

Versi 1.0 (Baseline Implementasi) | 29 September 2026

**Status:** disetujui untuk implementasi MVP pada 29 September 2026.
**Dokumen induk:** [PRD FixFlow Campus](./PRD_FixFlow_Campus.md).  
**Tujuan dokumen:** menetapkan perilaku produk untuk tiga modul lanjutan tanpa mengubah integritas sistem pelaporan yang sudah berjalan.

## 1. Executive Summary

SIPEKA saat ini menangani laporan kerusakan fasilitas dari pelaporan sampai verifikasi. Ekspansi ini mengubah SIPEKA menjadi pusat layanan operasional pembelajaran kampus melalui tiga kapabilitas:

1. **Kesiapan ruang perkuliahan:** status kesiapan ruang berdasarkan checklist terkontrol dan keterkaitan dengan laporan kerusakan.
2. **Booking ruang/laboratorium dan peminjaman alat:** pencarian ketersediaan, persetujuan, penggunaan, pengembalian, serta penanganan konflik dan kerusakan.
3. **Helpdesk layanan pembelajaran dan teknologi:** satu jalur permintaan untuk masalah Wi-Fi, akun, LMS, software laboratorium, dan teknologi pembelajaran.

Ekspansi tidak menjadikan SIPEKA sebagai LMS atau SIAKAD. Jadwal, mata kuliah, nilai, presensi akademik, dan materi pembelajaran tetap menjadi kewenangan sistem sumber. SIPEKA menyediakan satu pengalaman layanan, sementara integrasi institusional dilakukan kemudian melalui antarmuka yang terkontrol.

## 2. Baseline Produk

Kemampuan yang sudah tersedia dan wajib dipertahankan:

- role `REPORTER`, `COORDINATOR`, `TECHNICIAN`, dan `ADMIN`;
- laporan fasilitas dengan triage, assignment, pekerjaan, resolusi, dan verifikasi;
- cakupan teknisi berdasarkan gedung serta kategori;
- notifikasi assignment privat kepada teknisi terpilih;
- komentar, lampiran privat, histori status, audit, idempotensi, dan RLS;
- gedung TULT, GKU, A, B, C, D, dan E;
- modular monolith Next.js dengan PostgreSQL/Supabase.

Ekspansi harus bersifat backward-compatible: laporan dan assignment yang sudah ada tetap dapat dibaca dan diselesaikan.

## 3. Problem Statement

### 3.1 Kesiapan ruang

Status ruang sering baru diketahui ketika kelas dimulai. Informasi AC, lampu, proyektor, jaringan, kebersihan, atau perlengkapan ruang tidak tersedia sebagai satu status yang dapat dipercaya. Laporan kerusakan juga belum otomatis diterjemahkan menjadi informasi apakah ruang masih layak digunakan.

### 3.2 Booking dan peminjaman

Ketersediaan ruang, laboratorium, dan peralatan dapat tersebar di spreadsheet atau percakapan. Hal ini menimbulkan risiko jadwal bertabrakan, persetujuan tidak terlacak, aset tidak jelas peminjamnya, serta kerusakan saat pengembalian tidak terhubung ke proses perbaikan.

### 3.3 Helpdesk pembelajaran

Kendala pembelajaran tidak selalu berupa kerusakan fasilitas. Masalah Wi-Fi, akun kampus, LMS, software laboratorium, dan perangkat pembelajaran memerlukan klasifikasi serta tim berbeda, tetapi pengguna membutuhkan satu jalur pengajuan dan pelacakan.

## 4. Product Vision, Goals, and Non-Goals

**Visi:** satu pintu layanan kampus yang membantu memastikan tempat, alat, dan teknologi pembelajaran siap digunakan serta setiap kendala mempunyai penanggung jawab yang jelas.

### 4.1 Goals

| ID | Goal | Indikator penerimaan awal |
| --- | --- | --- |
| G-01 | Status kesiapan ruang dapat dipercaya dan dapat ditelusuri. | Setiap status mempunyai checklist, pemeriksa, waktu berlaku, dan issue terkait. |
| G-02 | Mencegah booking ruang/lab yang bertabrakan. | Dua booking aktif untuk resource dan rentang waktu yang sama ditolak database. |
| G-03 | Menelusuri peminjaman aset individual. | Setiap checkout dan return mempunyai petugas, waktu, serta kondisi aset. |
| G-04 | Menyatukan helpdesk teknologi dengan workflow assignment. | Requester dapat mengikuti status; hanya petugas terpilih dapat bekerja. |
| G-05 | Memakai ulang kontrol keamanan SIPEKA. | RLS, audit, attachment privacy, versioning, dan idempotensi tetap berlaku. |
| G-06 | Menjaga aplikasi mudah dikembangkan. | Setiap modul memiliki batas domain dan tidak menggandakan identity/notification/audit. |

### 4.2 Non-Goals

Rilis ini tidak membangun:

- LMS, pengumpulan tugas, ujian, nilai, atau forum mata kuliah;
- SIAKAD, registrasi mata kuliah, presensi akademik resmi, atau pembayaran;
- optimasi jadwal kuliah otomatis;
- marketplace ruang/peralatan atau pembayaran denda;
- akses anonim ke jadwal, booking, laporan, atau detail peminjam;
- AI diagnosis, AI tutor, prediksi kerusakan, atau IoT;
- sinkronisasi produksi dengan sistem institusi sebelum pemilik data dan kontrak integrasi disetujui.

## 5. Target Users and Roles

### 5.1 Persona

| Persona | Kebutuhan utama |
| --- | --- |
| Mahasiswa | Mengetahui kesiapan ruang, memesan resource yang diizinkan, meminjam alat, dan meminta bantuan teknologi. |
| Dosen | Memastikan ruang/perangkat siap, memesan ruang/lab, serta melaporkan gangguan pembelajaran. |
| Staf/laboran | Menyetujui penggunaan, menyerahkan/menerima alat, memeriksa ruang, dan menangani kasus. |
| Koordinator layanan | Mengatur readiness exception, antrean laporan/helpdesk, assignment, dan verifikasi. |
| Teknisi/petugas dukungan | Menangani kasus sesuai kategori dan scope yang ditetapkan. |
| Administrator | Mengelola akun/master data sekaligus memproses booking ruang dan peminjaman alat. |

### 5.2 Pemetaan role MVP

Untuk menghindari migrasi role besar pada rilis pertama:

| Role saat ini | Makna pada ekspansi |
| --- | --- |
| `REPORTER` | Requester: mahasiswa, dosen, atau staf yang mengajukan laporan, booking, pinjaman, atau helpdesk. |
| `COORDINATOR` | Dispatcher operasional untuk laporan fasilitas, readiness exception, dan helpdesk; melakukan triage, assignment, serta verifikasi. |
| `TECHNICIAN` | Pelaksana layanan: teknisi fasilitas, teknisi IT, petugas teknologi pembelajaran, atau laboran yang diberi kategori. |
| `ADMIN` | Pengelola identitas/master data sekaligus approver booking dan pinjaman; melakukan alokasi, checkout, dan return tanpa memperoleh akses operasional helpdesk. |

**Keputusan MVP:** persona akademik belum menjadi role otorisasi. Hak booking ditentukan oleh policy resource dan akun aktif. Pemisahan mahasiswa/dosen/staf melalui integrasi identitas merupakan fase lanjutan.

## 6. Scope and Prioritization

| Prioritas | Cakupan |
| --- | --- |
| MUST | Checklist kesiapan, status ruang, issue-to-ticket, katalog resource, availability, request/approval booking, conflict guard, check-in, katalog aset, request/approval pinjaman, checkout/return, helpdesk ticket domain, routing scope, notification, audit, RLS. |
| SHOULD | Blackout/maintenance window, pengingat jatuh tempo, pembatalan oleh approver, kondisi aset dengan foto, unified inbox, filter dashboard. |
| COULD | Import jadwal CSV, recurring booking terbatas, waitlist, QR label generator, ekspor operasional. |
| WON'T pada rilis ini | Integrasi SIAKAD/LMS produksi, kalender eksternal dua arah, denda, IoT, AI, auto-scheduling, multi-campus. |

## 7. Core Features

### CLS-F01 — Katalog layanan dan routing [MUST]

Admin mengelola domain layanan, kategori, apakah lokasi wajib, apakah scope gedung wajib, tim/pelaksana yang berhak, dan target penyelesaian informatif. Kategori yang nonaktif tidak dapat dipakai request baru tetapi tetap tampil pada histori.

### CLS-F02 — Status kesiapan ruang [MUST]

Admin membuat template checklist. Koordinator atau petugas yang berwenang memeriksa ruang. Sistem menghitung status:

- `READY`: seluruh item wajib lulus;
- `LIMITED`: ruang masih dapat digunakan dengan keterbatasan tercatat;
- `NOT_READY`: terdapat kegagalan kritis;
- `NOT_CHECKED`: tidak ada pemeriksaan yang masih berlaku.

Status harus mempunyai `checked_at`, `valid_until`, pemeriksa, hasil per item, dan alasan override bila ada.

### CLS-F03 — Temuan kesiapan menjadi laporan [MUST]

Item gagal dapat menghasilkan laporan fasilitas yang terhubung dengan hasil pemeriksaan. Laporan mewarisi gedung, ruang, kategori, uraian temuan, dan sumber `READINESS_CHECK`. Pembuatan issue dan hubungan ke checklist harus atomik agar tidak ada status `NOT_READY` tanpa jejak penanganan untuk item kritis.

### CLS-F04 — Akses QR ruang [SHOULD]

QR berisi identifier resource yang tidak sensitif. Pengguna terautentikasi dapat membuka status ruang, fasilitas, booking yang boleh dilihat, dan tombol laporkan masalah. Scan QR tidak memberikan hak check-in atau akses detail pengguna lain.

### CLS-F05 — Katalog dan availability ruang/laboratorium [MUST]

Admin menetapkan resource yang dapat dipesan, kapasitas, fasilitas, jam operasional, durasi minimum/maksimum, lead time, approval policy, serta blackout. Requester dapat mencari resource berdasarkan gedung, waktu, kapasitas, jenis, dan fasilitas.

### CLS-F06 — Siklus booking [MUST]

Requester mengajukan tujuan, waktu, jumlah peserta, dan catatan. Admin menyetujui atau menolak. Sistem memeriksa konflik saat submit dan kembali saat approval. Booking aktif dapat dibatalkan dengan alasan. Check-in hanya tersedia dalam jendela waktu kebijakan dan booking berakhir sebagai `COMPLETED` atau `NO_SHOW`.

### CLS-F07 — Katalog dan peminjaman alat [MUST]

Peralatan dilacak per aset individual. Requester memilih jenis/jumlah dan periode. Admin menyetujui serta mengalokasikan aset, lalu mencatat checkout, batas pengembalian, return, dan kondisi. Aset rusak/bermasalah dapat membuat laporan fasilitas yang terhubung dengan transaksi pinjaman.

### CLS-F08 — Helpdesk pembelajaran dan teknologi [MUST]

Requester memilih kategori seperti Wi-Fi, akun, LMS, software laboratorium, atau perangkat pembelajaran. Lokasi wajib hanya untuk kategori tertentu. Koordinator melakukan triage dan memilih teknisi/petugas sesuai kategori serta scope gedung bila diperlukan. Hanya petugas terpilih yang menerima notifikasi dan dapat bekerja. Petugas mengajukan hasil, kemudian Koordinator memverifikasi sebelum kasus ditutup. Admin hanya mengelola akun, kategori, dan scope petugas—bukan membaca atau menangani isi helpdesk.

### CLS-F09 — Unified inbox dan notifikasi [MUST]

Pengguna memperoleh satu pusat notifikasi. Notifikasi hanya diberikan kepada penerima relevan: requester, approver, atau petugas terpilih. Isi tidak boleh membocorkan data sensitif. Event booking, pinjaman, readiness issue, dan helpdesk mempunyai kunci deduplikasi.

### CLS-F10 — Administrasi, audit, dan dashboard [SHOULD]

Admin mengelola master data serta ringkasan booking hari ini dan pinjaman terlambat. Koordinator melihat readiness dan antrean laporan/helpdesk. Semua keputusan approval, override, alokasi aset, checkout/return, perubahan status, dan assignment dicatat.

## 8. Functional Requirements

### Readiness

| ID | Requirement |
| --- | --- |
| CLS-FR01 | Admin dapat membuat template checklist berversi dan mengaitkannya ke satu atau lebih jenis ruang. |
| CLS-FR02 | Pemeriksa hanya dapat memakai template aktif; hasil menyimpan snapshot label, tingkat kritis, dan urutan item. |
| CLS-FR03 | Satu ruang maksimal mempunyai satu status readiness efektif untuk waktu yang sama; pemeriksaan baru tidak menghapus histori. |
| CLS-FR04 | Item kritis gagal menghasilkan `NOT_READY`; item nonkritis dapat menghasilkan `LIMITED` sesuai aturan template. |
| CLS-FR05 | Override hasil memerlukan role `COORDINATOR`, alasan, waktu kedaluwarsa, dan audit before/after. |
| CLS-FR06 | Pembuatan ticket dari temuan menyimpan `readiness_check_id` dan `readiness_result_id`; percobaan ulang tidak membuat ticket ganda. |
| CLS-FR07 | Status publik dalam aplikasi hanya menampilkan kondisi ruang dan waktu pemeriksaan, bukan identitas atau catatan internal petugas. |

### Booking ruang/laboratorium

| ID | Requirement |
| --- | --- |
| CLS-FR08 | Availability dihitung dari jam operasional, blackout, booking aktif, serta zona waktu layanan. |
| CLS-FR09 | Submit memerlukan resource aktif, waktu masa depan, durasi valid, tujuan, dan jumlah peserta tidak melebihi kapasitas. |
| CLS-FR10 | Approval mengunci request dan memeriksa ulang konflik dalam transaksi yang sama. |
| CLS-FR11 | Database menolak overlap booking berstatus `APPROVED` atau `CHECKED_IN` untuk resource yang sama. |
| CLS-FR12 | Requester dapat membatalkan booking miliknya sebelum cutoff; setelah cutoff hanya Admin yang dapat membatalkan dengan alasan. |
| CLS-FR13 | Check-in hanya oleh pemilik booking dalam jendela yang dikonfigurasi; QR tidak menggantikan verifikasi sesi. |
| CLS-FR14 | Admin dapat menandai `NO_SHOW`; sistem tidak melakukan auto-cancel sebelum kebijakan operasional disetujui. |
| CLS-FR15 | Pengguna lain hanya melihat slot sibuk, bukan nama, tujuan, atau identitas pemesan. |

### Peminjaman alat

| ID | Requirement |
| --- | --- |
| CLS-FR16 | Setiap aset mempunyai kode unik, jenis, lokasi induk, kondisi, dan status operasional. |
| CLS-FR17 | Approval mengalokasikan aset tersedia; satu aset tidak boleh dialokasikan pada dua periode aktif yang overlap. |
| CLS-FR18 | Checkout dilakukan petugas dan mencatat kondisi awal, waktu, peminjam, serta due date. |
| CLS-FR19 | Return mencatat kondisi akhir dan waktu server; perbedaan kondisi wajib diberi catatan. |
| CLS-FR20 | Aset rusak saat return berubah menjadi `MAINTENANCE` dan dapat menghasilkan ticket terhubung secara atomik. |
| CLS-FR21 | Pinjaman terlambat ditandai berdasarkan due date, tetapi denda finansial tidak dihitung. |
| CLS-FR22 | Penghapusan aset yang pernah dipinjam dilarang; aset dinonaktifkan tanpa memutus histori. |

### Helpdesk dan lintas modul

| ID | Requirement |
| --- | --- |
| CLS-FR23 | Ticket mempunyai domain `FACILITY`, `IT_SUPPORT`, atau `LEARNING_SUPPORT`; ticket lama dimigrasikan sebagai `FACILITY`. |
| CLS-FR24 | Kategori menentukan apakah gedung/ruang wajib dan apakah assignment memerlukan scope gedung. |
| CLS-FR25 | Pelaksana harus aktif, mempunyai kategori yang cocok, dan—bila diwajibkan kategori—scope gedung yang cocok. |
| CLS-FR26 | Helpdesk memakai workflow ticket yang sudah ada dan tidak membuat status paralel yang maknanya sama. |
| CLS-FR27 | Perubahan domain/kategori saat triage tidak boleh memperluas akses pihak yang sebelumnya tidak berhak. |
| CLS-FR28 | Hanya petugas yang dipilih menerima notifikasi assignment dan izin kerja; petugas lain tidak melihat isi kasus. |
| CLS-FR29 | Notifikasi requester dibuat untuk keputusan approval/rejection, permintaan informasi, perubahan penting, dan resolusi. |
| CLS-FR30 | Daftar aktivitas lintas modul menggunakan pagination, filter, dan object-level authorization. |
| CLS-FR31 | Semua command mutasi memakai CSRF, Origin check, request ID, idempotency key, transaksi, dan audit. |

## 9. Business Rules

| ID | Rule |
| --- | --- |
| CLS-BR01 | Status kesiapan adalah snapshot berbatas waktu, bukan jaminan kondisi permanen. |
| CLS-BR02 | Hanya pemeriksaan dengan template aktif dan pemeriksa berwenang yang menghasilkan status resmi. |
| CLS-BR03 | Kegagalan kritis tidak boleh disembunyikan oleh override tanpa alasan dan batas waktu. |
| CLS-BR04 | Availability yang ditampilkan bukan reservasi; kepastian baru terjadi setelah commit booking yang sah. |
| CLS-BR05 | Waktu booking menggunakan interval setengah terbuka `[start, end)` sehingga booking berurutan tidak dianggap overlap. |
| CLS-BR06 | Persetujuan tidak dapat melewati blackout, status resource nonaktif, atau konflik. |
| CLS-BR07 | Admin tidak dapat mengubah identitas requester atau membuat approval tanpa event audit; akun Admin tidak menjadi requester booking/loan pada MVP. |
| CLS-BR08 | Checkout memerlukan booking/pinjaman approved dan alokasi aset yang masih aktif. |
| CLS-BR09 | Kondisi aset adalah histori append-only; koreksi memakai event koreksi beralasan. |
| CLS-BR10 | Data pengguna lain tidak ditampilkan pada kalender availability. |
| CLS-BR11 | Kategori layanan adalah sumber routing; label bebas tidak memberikan izin assignment. |
| CLS-BR12 | Lokasi wajib untuk gangguan fasilitas, opsional/bersyarat untuk helpdesk digital. |
| CLS-BR13 | Satu ticket tetap mempunyai maksimal satu assignment aktif. |
| CLS-BR14 | Notifikasi mengikuti event yang berhasil disimpan dan tidak dikirim bila transaksi utama rollback. |
| CLS-BR15 | Kewenangan operasional Admin dibatasi pada booking dan pinjaman; role tersebut tidak otomatis dapat membaca atau menangani laporan/helpdesk. |
| CLS-BR16 | Semua relasi historis memakai FK dan soft-deactivation; master data yang telah dipakai tidak dihapus. |

## 10. Status and User Flows

### 10.1 Readiness

```mermaid
flowchart LR
  A[Template aktif] --> B[Pemeriksa mengisi checklist]
  B --> C{Hasil}
  C -->|Semua wajib lulus| D[READY]
  C -->|Gangguan nonkritis| E[LIMITED]
  C -->|Item kritis gagal| F[NOT_READY]
  E --> G[Ticket terkait bila diperlukan]
  F --> H[Ticket wajib untuk temuan kritis]
  H --> I[Workflow perbaikan SIPEKA]
  I --> J[Pemeriksaan ulang]
```

### 10.2 Booking

| Dari | Aksi | Aktor | Ke |
| --- | --- | --- | --- |
| — | SUBMIT | Requester | `PENDING_APPROVAL` |
| `PENDING_APPROVAL` | APPROVE | Admin | `APPROVED` |
| `PENDING_APPROVAL` | REJECT | Admin | `REJECTED` |
| `PENDING_APPROVAL`, `APPROVED` | CANCEL | Pemilik sesuai cutoff / Admin | `CANCELLED` |
| `APPROVED` | CHECK_IN | Pemilik | `CHECKED_IN` |
| `CHECKED_IN` | COMPLETE | Admin/System command | `COMPLETED` |
| `APPROVED` | MARK_NO_SHOW | Admin | `NO_SHOW` |

`REJECTED`, `CANCELLED`, `COMPLETED`, dan `NO_SHOW` adalah terminal. Perubahan waktu pada booking `APPROVED` dilakukan sebagai reschedule command yang memeriksa ulang konflik dan mencatat histori, bukan edit langsung.

### 10.3 Peminjaman alat

| Dari | Aksi | Aktor | Ke |
| --- | --- | --- | --- |
| — | SUBMIT | Requester | `PENDING_APPROVAL` |
| `PENDING_APPROVAL` | APPROVE_AND_ALLOCATE | Admin | `APPROVED` |
| `PENDING_APPROVAL` | REJECT | Admin | `REJECTED` |
| `APPROVED` | CHECK_OUT | Admin | `ON_LOAN` |
| `ON_LOAN` | RETURN | Admin | `RETURNED` atau `RETURNED_WITH_ISSUE` |
| `PENDING_APPROVAL`, `APPROVED` | CANCEL | Pemilik/Admin sesuai aturan | `CANCELLED` |

Keterlambatan merupakan indikator turunan `due_at < now()` pada `ON_LOAN`, bukan status terminal baru.

### 10.4 Helpdesk

Helpdesk menggunakan matriks status ticket existing: `SUBMITTED → NEED_INFORMATION/TRIAGED → ASSIGNED → IN_PROGRESS/WAITING → RESOLVED → CLOSED`, termasuk `REJECTED` dan `CANCELLED` sesuai aturan existing.

## 11. Data Requirements

### 11.1 Perluasan ticket/helpdesk

| Entity/field | Fungsi |
| --- | --- |
| `service_domains` | Domain stabil: FACILITY, IT_SUPPORT, LEARNING_SUPPORT. |
| `ticket_categories.service_domain_id` | Mengelompokkan kategori dan menentukan routing. |
| `ticket_categories.requires_location` | Menentukan apakah room wajib saat create/triage. |
| `ticket_categories.requires_building_scope` | Menentukan validasi gedung pada assignment. |
| `tickets.service_domain_id` | Domain ticket; existing di-backfill FACILITY. |
| `tickets.origin_type` | Sumber USER, READINESS, atau LOAN; ticket lama di-backfill USER. |
| `readiness_issue_tickets` / `loan_issue_tickets` | Link bertipe kuat antara ticket dan temuan sumber; setiap temuan maksimal membuat satu ticket. |

### 11.2 Readiness

- `readiness_templates`
- `readiness_template_items`
- `room_readiness_checks`
- `room_readiness_results`
- `readiness_issue_tickets`

Template dan item tidak ditafsirkan ulang setelah digunakan; check menyimpan snapshot yang diperlukan untuk histori.

### 11.3 Booking

- `bookable_resources`
- `resource_features`
- `bookable_resource_features`
- `resource_availability_rules`
- `resource_blackouts`
- `bookings`
- `booking_histories`

### 11.4 Peminjaman

- `equipment_types`
- `equipment_assets`
- `loan_requests`
- `loan_request_items`
- `loan_allocations`
- `loan_events`
- `loan_issue_tickets`

### 11.5 Relasi dan retensi

- Semua ID domain menggunakan UUID dan timestamp server menggunakan `timestamptz`.
- Rentang waktu disimpan dalam UTC dan ditampilkan menggunakan zona layanan.
- Booking, loan, check, dan event historis tidak dihapus melalui UI.
- PII minimum: identitas requester berasal dari akun; kalender umum tidak menduplikasinya.
- Retensi resmi tetap [NEEDS CLARIFICATION] sebelum pilot institusional.

## 12. API and UI Requirements

### 12.1 Halaman utama

| Route UI | Pengguna | Fungsi |
| --- | --- | --- |
| `/app/readiness` | Semua role terautentikasi | Status ruang dan pencarian gedung. |
| `/app/readiness/[roomId]` | Semua; aksi terbatas | Detail status, checklist, issue terkait, QR entry. |
| `/app/bookings` | Requester/Admin | Booking saya atau antrean approval. |
| `/app/bookings/new` | Requester | Cari availability dan ajukan booking. |
| `/app/loans` | Requester/Admin | Pinjaman saya atau antrean operasional. |
| `/app/helpdesk` | Requester/Coordinator/Technician | Daftar kasus sesuai scope. |
| `/app/helpdesk/new` | Requester | Buat permintaan bantuan. |
| `/app/admin/services` | Admin | Katalog layanan, resource, alat, dan checklist. |

### 12.2 Endpoint minimum

- `GET /api/v1/readiness/rooms`
- `GET /api/v1/readiness/rooms/{roomId}`
- `POST /api/v1/readiness/checks`
- `POST /api/v1/readiness/checks/{checkId}/issues`
- `GET /api/v1/bookable-resources`
- `GET /api/v1/bookable-resources/{id}/availability`
- `GET|POST /api/v1/bookings`
- `POST /api/v1/bookings/{id}/decisions`
- `POST /api/v1/bookings/{id}/check-in`
- `POST /api/v1/bookings/{id}/cancel`
- `GET|POST /api/v1/loans`
- `POST /api/v1/loans/{id}/decisions`
- `POST /api/v1/loans/{id}/checkout`
- `POST /api/v1/loans/{id}/return`
- existing `/api/v1/tickets*` diperluas dengan `service_domain` dan aturan location bersyarat.

Semua list harus paginated. Semua mutasi memakai error envelope existing dan `Idempotency-Key` untuk command yang dapat dicoba ulang.

## 13. Notification Requirements

| Event | Penerima |
| --- | --- |
| Booking submitted | Admin. |
| Booking approved/rejected/cancelled | Requester. |
| Booking mendekati waktu penggunaan | Requester; pengingat terjadwal masuk SHOULD. |
| Loan approved/rejected | Requester. |
| Loan checked out/due/overdue/returned | Requester dan Admin sesuai event. |
| Readiness menjadi NOT_READY | Coordinator terkait; petugas hanya setelah assignment. |
| Helpdesk assigned | Hanya petugas terpilih. |
| Helpdesk meminta informasi/diresolusikan | Requester. |

Notifikasi menyimpan `event_key` unik agar retry tidak menggandakan pesan.

## 14. Security and Privacy Requirements

- RLS wajib pada seluruh tabel baru.
- Requester hanya membaca booking, loan, dan kasus miliknya.
- Availability untuk pengguna lain hanya mengungkap slot sibuk.
- Petugas hanya membaca ticket yang pernah atau sedang ditugaskan kepadanya sesuai aturan event existing.
- Coordinator tidak memperoleh data administrasi akun atau credential.
- Admin dapat membaca tujuan booking dan detail pinjaman yang diperlukan untuk keputusan, tetapi tidak otomatis memperoleh isi laporan/helpdesk.
- QR hanya membawa opaque identifier; tidak memuat email, nama, token sesi, atau detail booking.
- Semua approval, override, checkout, return, dan reschedule memerlukan actor dari sesi server.
- Data sensitif akun atau kredensial tidak boleh ditulis ke komentar, snapshot, log, atau notifikasi.
- Rate limit diterapkan pada pencarian availability, check-in, create request, dan mutasi status.
- Export massal dan integrasi institusi memerlukan izin terpisah.

## 15. Non-Functional Requirements

| Area | Requirement |
| --- | --- |
| Performance | p95 availability dan list di bawah 3 detik pada data uji 1.000 booking dan 1.000 ticket; cold start dicatat terpisah. |
| Concurrency | Dua approval/booking paralel tidak boleh menghasilkan overlap atau alokasi aset ganda. |
| Accessibility | Alur utama dapat digunakan dengan keyboard, focus terlihat, label/error terhubung, status tidak bergantung warna. |
| Responsive | Tidak ada horizontal overflow pada 360 px; kalender mempunyai alternatif list pada mobile. |
| Reliability | Mutasi lintas tabel atomik; retry dengan key sama menghasilkan satu outcome. |
| Observability | Request ID, safe audit, health check, dan error classification tersedia tanpa mencatat secret/PII berlebih. |
| Maintainability | Domain readiness, booking, loans, dan tickets terpisah pada module boundary; shared helper tidak mengandung aturan bisnis spesifik. |
| Cost | Tidak menambah layanan berbayar wajib pada demo lokal/personal. |

## 16. Analytics and Success Metrics

Metrik hanya dihitung dari event tersimpan dan definisinya didokumentasikan:

- persentase ruang `READY`, `LIMITED`, `NOT_READY`, dan `NOT_CHECKED` per gedung;
- waktu dari temuan readiness ke ticket dibuat dan ticket ditutup;
- utilization resource berdasarkan booking `CHECKED_IN/COMPLETED`, bukan request mentah;
- approval turnaround booking dan loan;
- no-show rate;
- jumlah aset `AVAILABLE`, `ON_LOAN`, `MAINTENANCE`, dan overdue;
- volume helpdesk per domain/kategori;
- first-response dan resolution time tanpa mencampurkan waktu tunggu bila kebijakan belum ditetapkan;
- satisfaction opsional setelah kasus selesai [SHOULD].

Metrik tidak boleh dipakai sebagai evaluasi individu tanpa kebijakan dan persetujuan kampus.

## 17. Acceptance Criteria

### CLS-AC01 — Readiness resmi

**Given** template aktif dengan satu item kritis, **when** pemeriksa berwenang menandai item gagal, **then** check tersimpan `NOT_READY`, hasil snapshot tersedia, dan issue kritis mempunyai ticket terkait tepat satu kali.

### CLS-AC02 — Readiness privacy

**Given** pengguna biasa membuka QR ruang, **when** status ditampilkan, **then** pengguna melihat kondisi dan waktu berlaku tanpa catatan internal atau identitas pemeriksa yang tidak diperlukan.

### CLS-AC03 — Booking conflict

**Given** satu booking approved, **when** dua transaksi mencoba menyetujui slot overlap pada resource yang sama, **then** tepat satu berhasil dan yang lain menerima conflict tanpa commit parsial.

### CLS-AC04 — Booking authorization

**Given** booking milik pengguna A, **when** pengguna B mengganti ID pada URL/API, **then** detail privat tidak ditemukan dan B tidak dapat membatalkan/check-in.

### CLS-AC05 — Booking lifecycle

**Given** booking approved dalam jendela check-in, **when** pemilik scan QR dan check-in, **then** status menjadi `CHECKED_IN`, waktu server tercatat, dan retry tidak membuat event ganda.

### CLS-AC06 — Equipment allocation

**Given** satu aset tersedia, **when** dua loan overlap disetujui bersamaan, **then** aset hanya teralokasi ke satu loan.

### CLS-AC07 — Return with issue

**Given** aset `ON_LOAN`, **when** petugas menerima kondisi rusak, **then** loan menjadi `RETURNED_WITH_ISSUE`, aset `MAINTENANCE`, dan ticket terkait dibuat atomik.

### CLS-AC08 — Helpdesk location rule

**Given** kategori LMS tidak mewajibkan lokasi dan kategori proyektor mewajibkan lokasi, **when** requester mengirim masing-masing kasus, **then** kasus LMS dapat dibuat tanpa room sedangkan proyektor ditolak tanpa room.

### CLS-AC09 — Helpdesk assignment

**Given** kasus IT tanpa scope gedung, **when** coordinator menugaskan petugas kategori yang cocok, **then** hanya petugas terpilih menerima notifikasi dan petugas lain tidak dapat membaca/menulis kasus.

### CLS-AC10 — Backward compatibility

**Given** ticket fasilitas lama dan histori assignment, **when** migrasi ekspansi diterapkan, **then** ticket tetap domain `FACILITY`, lokasi dan histori tidak berubah, serta workflow sampai `CLOSED` tetap lulus.

### CLS-AC11 — Audit

**Given** approval, override, checkout, return, atau perubahan policy, **when** command berhasil, **then** audit menyimpan actor, resource, action, request ID, waktu, dan perubahan aman tanpa secret.

### CLS-AC12 — Accessibility and responsive UI

**Given** viewport 360 px dan keyboard-only, **when** pengguna menyelesaikan create booking serta create helpdesk request, **then** seluruh input/action dapat diakses, error terbaca, dan tidak ada horizontal overflow.

## 18. Release Boundaries

### Release A — Foundation + Readiness

- katalog domain/kategori layanan;
- perluasan ticket yang backward-compatible;
- template dan check readiness;
- status ruang dan issue-to-ticket;
- QR entry terautentikasi.

### Release B — Booking + Equipment Loans

- availability dan booking approval;
- conflict protection dan check-in;
- katalog aset, loan approval, checkout, return, dan issue-to-ticket.

### Release C — Helpdesk + Unified Operations

- form helpdesk multi-domain;
- routing kategori/lokasi;
- unified notification/inbox;
- dashboard operasional dan hardening.

Setiap release dapat dinonaktifkan dengan feature flag dan tidak boleh menghalangi workflow laporan existing.

## 19. Risks and Mitigations

| Risiko | Mitigasi |
| --- | --- |
| Scope berubah menjadi super-app/LMS | Pertahankan non-goals dan release gate; integrasikan, jangan duplikasi sistem akademik. |
| Role tunggal terlalu terbatas | Gunakan role existing pada MVP; rancang capability/membership sebagai keputusan sebelum integrasi institusional. |
| Double booking/alokasi | Constraint database, row lock, idempotency, dan integration race test. |
| Status readiness cepat usang | `valid_until`, label waktu pemeriksaan, dan `NOT_CHECKED` setelah kedaluwarsa. |
| Kalender membocorkan identitas | Availability hanya busy/free; detail owner object-scoped. |
| Master data tidak terawat | Soft-deactivation, audit, owner operasional, dan review berkala. |
| Notifikasi berlebihan | Matriks event/penerima, dedupe key, preferensi di fase lanjutan. |
| Integrasi SIAKAD/LMS tidak tersedia | MVP berjalan tanpa integrasi; sediakan adapter boundary, bukan ketergantungan tersembunyi. |

## 20. Open Questions / Needs Clarification

Pertanyaan berikut tidak menghalangi penyusunan teknis, tetapi harus diputuskan sebelum pilot nyata:

1. Berapa akun Admin operasional yang memproses booking/loan dan bagaimana mekanisme approver pengganti?
2. Apakah semua `REPORTER` boleh booking, atau perlu membedakan mahasiswa, dosen, organisasi, dan staf?
3. Apakah kategori booking tertentu memerlukan surat/keterangan pendukung?
4. Berapa lead time, cutoff pembatalan, jendela check-in, serta maksimum durasi?
5. Apakah recurring booking masuk MVP atau ditunda?
6. Siapa yang boleh melakukan readiness check resmi?
7. Berapa lama status readiness berlaku per jenis ruang?
8. Aset apa yang boleh dipinjam, berapa maksimum, dan apakah penjamin diperlukan?
9. Bagaimana kebijakan kehilangan/kerusakan tanpa membangun pembayaran/denda?
10. Apakah requester perlu memberikan rating/kepuasan setelah helpdesk ditutup?
11. Apakah jadwal kelas tersedia melalui API, file resmi, atau belum dapat diakses?
12. Berapa retensi booking, loan, helpdesk, attachment, dan audit?
13. Apakah institusi mempunyai SSO dan identifier pengguna yang stabil?
14. Apakah data penggunaan boleh dipakai untuk analitik, dan siapa yang berhak melihatnya?

### 20.1 Default MVP yang disetujui untuk implementasi

- Semua akun `REPORTER` aktif dapat mengajukan booking, pinjaman, dan helpdesk.
- Semua Admin aktif menjadi antrean approver booking/pinjaman; event audit menyimpan Admin yang mengambil keputusan.
- Kebijakan awal booking: durasi 30-240 menit, lead time 60 menit, pembatalan mandiri sampai 120 menit sebelum mulai, dan check-in 30 menit sebelum sampai 15 menit sesudah mulai.
- Coordinator dan Technician dengan scope gedung sesuai dapat melakukan readiness check resmi; hasil berlaku 8 jam.
- Temuan readiness kritis selalu membuat ticket fasilitas secara atomik saat finalisasi.
- Recurring booking, dokumen pendukung, pembayaran/denda, dan integrasi institusi tetap ditunda.
- Admin melakukan checkout/return fisik; bila pilot membutuhkan laboran, capability model dibuat pada perubahan terpisah.
- UI menggunakan istilah “Petugas” untuk helpdesk dan “Teknisi” untuk laporan fasilitas.
- Hasil helpdesk diverifikasi Coordinator sebelum ditutup; rating requester ditunda.
- Retensi dan akses analitik institusional belum diaktifkan pada demo dan tetap memerlukan keputusan pilot.

## 21. Definition of Done

Sebuah release dianggap selesai hanya bila:

- requirement dan acceptance criteria release terpetakan ke implementasi/test;
- migration dapat diterapkan pada database existing dan fresh reset;
- rollback/failure tidak meninggalkan status parsial;
- lint, typecheck, unit, contract, integration, RLS, concurrency, build, dan E2E kritis lulus;
- route dan UI memiliki loading, empty, error, forbidden, conflict, dan success state;
- akses keyboard, mobile, privacy, dan audit diverifikasi;
- OpenAPI, panduan pengguna, runbook, seed fiktif, dan keputusan proyek diperbarui;
- tidak ada integrasi eksternal atau data nyata yang diaktifkan tanpa izin eksplisit.

## 22. References

- [PRD FixFlow Campus](./PRD_FixFlow_Campus.md)
- [Implementation Plan existing](./IMPLEMENTATION_PLAN.md)
- [1EdTech Learning Tools Interoperability](https://standards.1edtech.org/lti/specifications/core/lti-spec1p3p1)
- [1EdTech Edu-API](https://www.1edtech.org/standards/edu-api)
- [1EdTech Standards](https://standards.1edtech.org/)
