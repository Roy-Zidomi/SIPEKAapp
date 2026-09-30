# Riset Perbandingan Aplikasi untuk Proposal SIPEKA Campus

Tanggal riset: 30 September 2026  
Tujuan: memahami posisi SIPEKA Campus terhadap sistem yang sudah tersedia sebelum menyusun proposal ringkas.

## 1. Konteks produk yang diaudit

SIPEKA Campus adalah aplikasi web pusat layanan operasional pembelajaran, bukan LMS dan bukan SIAKAD. Audit dokumentasi, source code, migrasi basis data, serta pengujian menunjukkan lima domain yang sudah terhubung:

1. pelaporan kerusakan fasilitas;
2. pemeriksaan kesiapan ruang;
3. booking ruang atau laboratorium;
4. peminjaman alat per aset individual;
5. helpdesk teknologi informasi dan pembelajaran.

Sistem mempertahankan empat role:

- `REPORTER`: mengajukan laporan, booking, pinjaman, dan helpdesk;
- `COORDINATOR`: melakukan triage, penugasan, serta verifikasi laporan dan helpdesk;
- `TECHNICIAN`: menangani pekerjaan yang secara aktif ditugaskan kepadanya;
- `ADMIN`: mengelola akun/master data serta memproses booking dan pinjaman.

Teknisi didaftarkan oleh Admin dengan cakupan gedung dan kategori layanan. Untuk data awal, gedung yang didukung adalah TULT, GKU, A, B, C, D, dan E. Koordinator hanya dapat memilih teknisi yang cocok dengan lokasi dan kategori. Hanya teknisi terpilih yang melihat penugasan dan menerima notifikasi.

Workflow laporan/helpdesk adalah `SUBMITTED → NEED_INFORMATION/TRIAGED → ASSIGNED → IN_PROGRESS/WAITING → RESOLVED → CLOSED`, dengan `REJECTED` dan `CANCELLED` sebagai status akhir alternatif. Status `RESOLVED` sengaja dipisahkan dari `CLOSED`: pekerjaan baru ditutup setelah diverifikasi Koordinator.

Kesiapan ruang menggunakan checklist berbatas waktu; kegagalan kritis dapat membuat laporan fasilitas terkait. Booking diperiksa ulang saat persetujuan dan dilindungi database dari jadwal aktif yang tumpang tindih. Pinjaman mencatat alokasi unit/serial, checkout, return, kondisi, serta laporan kerusakan. Inbox dan Web Push hanya dikirim kepada pihak relevan.

Fondasi teknisnya adalah Next.js 16, React 19, TypeScript, PostgreSQL/Supabase, Supabase Auth/Storage, Row Level Security, transaksi, optimistic versioning, idempotency, audit trail, Vitest, dan Playwright. Hasil verifikasi lokal terakhir: lint, typecheck, 52 unit/contract tests, production build, 14 integration tests, 16 public responsive E2E, forward migration 006–012, dan database lint lulus. Empat authenticated E2E dilewati karena kredensial fixture tidak disediakan.

## 2. Aplikasi institusional yang relevan

Perbandingan berikut hanya memakai kemampuan yang dijelaskan pada dokumentasi publik. Kolom “ruang diferensiasi” adalah analisis terhadap sasaran SIPEKA, bukan penilaian bahwa aplikasi pembanding buruk atau tidak mampu dikonfigurasi lebih lanjut.

| Aplikasi | Kemampuan yang terdokumentasi | Relevansi dan ruang diferensiasi SIPEKA |
| --- | --- | --- |
| iGracias — Aplikasi Masukan dan Komplain | Digunakan oleh pegawai, mahasiswa, alumni, orang tua, dan dosen; tiket didistribusikan ke unit/person berdasarkan pemetaan layanan dan dikaitkan dengan SLA. | Menjadi pembanding terdekat untuk intake keluhan. Dokumentasi publik yang ditinjau belum menunjukkan kesiapan ruang, booking, pinjaman aset serial, dan alur perbaikan fasilitas dalam satu konteks yang sama. |
| Aplikasi Service Desk PuTI | Katalog resmi menyebut aplikasi ini membantu ticketing PuTI dari sisi helpdesk dan customer peminta tiket. | Kuat sebagai pembanding helpdesk TI. SIPEKA memfokuskan eksperimen pada hubungan helpdesk dengan lokasi kampus, teknisi berscope, fasilitas, readiness, booking, dan pinjaman. |
| iFIK | Aplikasi internal FIK mencakup beberapa layanan, termasuk peminjaman ruangan, serta menampilkan informasi ruang terisi atau tersedia. | Membuktikan kebutuhan booking ruang pada lingkungan kampus. SIPEKA menguji konsolidasi lintas gedung dan pengaitan masalah penggunaan ruang ke workflow perbaikan. |
| SIAK Telkom University Jakarta | Panduan publik menjelaskan aplikasi web untuk operasional peminjaman ruangan dan melihat ketersediaan ruang. | Relevan untuk availability dan persetujuan ruang. SIPEKA menambahkan readiness, helpdesk, pinjaman alat per serial, dan dispatch teknisi dalam satu model layanan. |

Temuan utama: berdasarkan dokumentasi yang tersedia, fungsi pengaduan, helpdesk TI, dan peminjaman ruang telah mempunyai solusi masing-masing. Nilai penelitian SIPEKA bukan menciptakan ulang satu formulir pengaduan, melainkan menguji apakah layanan tempat, alat, dan dukungan teknologi dapat disatukan tanpa mengaburkan kewenangan tiap role.

## 3. Produk global sebagai benchmark pola fitur

| Produk | Kemampuan yang relevan | Pelajaran untuk SIPEKA |
| --- | --- | --- |
| FMX | Mendukung maintenance, inspeksi, penjadwalan/reservasi fasilitas, inventori, pendidikan tinggi, serta auto-assignment berdasarkan skill, lokasi, dan workload. Complete facilities use case dibentuk dari beberapa produk FMX. | Pembanding global paling dekat. SIPEKA mengambil pola dispatch berbasis lokasi/keahlian dan kalender bebas konflik, tetapi membatasi MVP pada workflow kampus dan empat role yang sudah disepakati. |
| MaintainX | Memusatkan work request, assignment ke tim/teknisi, pemantauan progres, asset/location, QR request portal, work order berulang, dan laporan maintenance. | Menguatkan pentingnya aset/lokasi, riwayat pekerjaan, dan request portal. Preventive maintenance lanjutan tetap di luar MVP SIPEKA. |
| Cheqroom | Menangani reservation, checkout/check-in, QR/barcode, chain of custody, pengingat keterlambatan, kondisi/flag saat return, dan audit history aset. | Menjadi acuan peminjaman alat. SIPEKA menerapkan alokasi aset individual, kondisi pengembalian, dan hubungan kerusakan ke ticket, tetapi belum memasukkan scanning maupun tanda tangan digital. |
| Jira Service Management | Menyediakan help center, request type, dynamic form, approval, queue, routing, SLA, automation, asset context, dan tracking dari submission sampai resolution. | Menjadi acuan helpdesk dan workflow terukur. SIPEKA menggunakan bahasa serta aturan kampus yang lebih sempit dan menghubungkan helpdesk dengan kesiapan ruang, booking, dan pinjaman. |

## 4. Posisi usulan SIPEKA

Posisi yang dapat dipertanggungjawabkan untuk proposal:

- SIPEKA adalah prototipe integrasi layanan operasional pembelajaran, bukan klaim pengganti seluruh aplikasi resmi kampus.
- Diferensiasinya terletak pada satu model data dan workflow yang menghubungkan readiness, gangguan, assignment, booking, loan, helpdesk, audit, dan notifikasi.
- Assignment fasilitas divalidasi berdasarkan gedung serta kategori; bukan sekadar daftar teknisi bebas.
- Notifikasi memakai prinsip least privilege: hanya requester, approver, koordinator terkait, atau teknisi terpilih yang menerima event.
- Integritas konflik booking dan alokasi alat dijaga di database, bukan hanya antarmuka.
- Keputusan `RESOLVED` belum berarti selesai sampai Koordinator memverifikasi hasil.
- Bahasa, gedung, kategori, dan kebijakan dapat disesuaikan untuk konteks pilot kampus.

## 5. Batas klaim dan rekomendasi

Proposal sebaiknya tidak menyatakan bahwa kampus belum mempunyai aplikasi pengaduan, helpdesk, atau peminjaman ruang. Klaim manfaat seperti penghematan waktu dan peningkatan kepuasan juga belum boleh dinyatakan sebagai hasil sebelum pilot terukur.

Untuk pilot, SIPEKA sebaiknya diposisikan sebagai:

1. prototipe pada data fiktif atau unit terbatas;
2. sarana menguji konsistensi alur dan pembatasan akses;
3. kandidat integrasi, bukan pengganti langsung, sampai pemilik proses dan data menyetujui;
4. sistem yang tidak menangani nilai, KRS, presensi akademik resmi, materi LMS, atau pembayaran.

## 6. Sumber resmi

Diakses 30 September 2026.

1. Telkom University, [User Manual Aplikasi Masukan dan Komplain](https://faq.telkomuniversity.ac.id/wp-content/uploads/2020/11/User-manual-Aplikasi-Masukan-dan-Komplain-Pegawai.pdf).
2. Direktorat PuTI Telkom University, [Katalog Aplikasi HKI PuTI](https://it.telkomuniversity.ac.id/katalog-aplikasi-hki-puti/).
3. Laboratorium FIK Telkom University, [iFIK](https://ifik.telkomuniversity.ac.id/).
4. Telkom University Jakarta, [User Guide SIAK](https://siak-jkt.telkomuniversity.ac.id/assets/manual_book/User%20Guide%20Siak%20V1.2%20%28Mahasiswa%29.pdf).
5. FMX, [Facilities Management Software](https://www.gofmx.com/facilities-management-software/).
6. MaintainX, [Work Request Management](https://www.getmaintainx.com/use-cases/work-request-management).
7. Cheqroom, [Asset Check-Out Software](https://www.cheqroom.com/features/checkouts/).
8. Atlassian, [Jira Service Management — ITSM Guide](https://www.atlassian.com/collections/service/guides/it-service-management).

