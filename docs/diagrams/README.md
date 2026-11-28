# Diagram & Wireframe SIPEKA Campus

Dokumen desain yang digambar dari kode per 4 November 2026: skema dari `supabase/migrations` 001–027, alur dari `src/modules` dan `src/app/api`, tampilan dari `src/app/app`. Sudah mencakup aturan dan penutupan ruang booking, log aktivitas, dan ekspor CSV.

| File | Isi | Halaman |
| --- | --- | --- |
| [1-uml-dfd-sipeka-campus.pdf](1-uml-dfd-sipeka-campus.pdf) | Use case diagram (UML), DFD Level 0 (diagram konteks), DFD Level 1, dan DFD Level 2 untuk proses 3.0–8.0 | 9 |
| [2-erd-sipeka-campus.pdf](2-erd-sipeka-campus.pdf) | ERD konseptual (24 entitas inti) dan 8 ERD logis per bagian sistem yang memuat seluruh 50 tabel | 9 |
| [3-wireframe-sipeka-campus.pdf](3-wireframe-sipeka-campus.pdf) | Wireframe 12 halaman utama di desktop untuk setiap peran, ditambah tampilan ponsel | 13 |

Setiap PDF berukuran A3 mendatar dan berformat vektor, jadi tetap tajam saat diperbesar atau dicetak. Folder [png](png/) berisi setiap halaman sebagai gambar 3174 × 2244 piksel untuk ditempel di laporan atau presentasi. Nama filenya berpola `nomor dokumen-nomor halaman-judul`, misalnya `2-01-erd-konseptual.png`.

## Isi per halaman

| Dokumen | Halaman |
| --- | --- |
| 1. UML & DFD | 1 Use case · 2 DFD konteks · 3 DFD Level 1 · 4–9 DFD Level 2 proses 3.0 Laporan & Helpdesk, 4.0 Kesiapan Ruang, 5.0 Booking Ruang/Lab, 6.0 Peminjaman Alat, 7.0 Notifikasi & Web Push, 8.0 Job Terjadwal |
| 2. ERD | 1 ERD konseptual · 2 Akun, Lokasi & Pengaturan · 3 Layanan, Vendor & Teknisi · 4 Laporan & Interaksi · 5 Penanganan Laporan · 6 Kesiapan Ruang · 7 Booking Ruang/Lab · 8 Peminjaman Alat · 9 Notifikasi, Audit & Kontrol Teknis |
| 3. Wireframe | 1 Masuk · 2 Ringkasan Pelapor · 3 Buat Laporan · 4 Antrean Laporan · 5 Detail & Triage · 6 Tugas Teknisi · 7 Jadwal Ruang & Booking · 8 Peminjaman Alat · 9 Kesiapan Ruang · 10 Aturan & Penutupan Ruang · 11 Log Aktivitas · 12 Ekspor Data · 13 Tampilan Ponsel |

## Cara membaca

**Use case.** Keempat peran mewarisi aktor abstrak Pengguna (lihat panel *Generalisasi aktor*), sehingga lima use case di baris atas berlaku untuk semua peran. Garis lurus adalah asosiasi; panah putus-putus adalah «extend». Penjadwal (Cron) adalah aktor sistem untuk job harian.

**DFD.** Notasi yang dipakai adalah Gane & Sarson:

- Kotak biru adalah entitas eksternal.
- Kotak hijau bersudut tumpul bernomor adalah proses.
- Kotak kuning yang terbuka di kanan adalah penyimpan data.

Keterangan simbol use case dan DFD ditulis sekali saja, di bawah halaman pertama (use case).

Entitas dan penyimpan yang dipakai beberapa proses digambar ulang dengan tanda duplikat, sehingga setiap aliran berupa garis lurus. Hampir semua proses yang mengubah data juga menulis D9 Log Audit dan memakai D10 Kontrol Permintaan. Aliran itu tidak digambar agar diagram terbaca, kecuali pada proses yang memang mengurusnya: 8.4, 8.6, dan 9.0.

**ERD.** Setiap tabel digambar sebagai kartu: kepala berwarna berisi nama tabel, kolom kiri berisi kunci (PK/FK/UQ), dan kolom kanan berisi `nama (TIPE)`. Kolom kunci ditebalkan dan digarisbawahi.

- Warna kepala tabel menunjukkan jenisnya:
  - hijau: entitas utama
  - biru: data induk/referensi
  - kuning: detail dan proses
  - abu-abu: tabel penghubung M:N
  - jingga: riwayat dan log
  - merah: teknis/antrean
  - ungu: akun Supabase Auth
- Relasi digambar sebagai panah dari tabel induk ke tabel anak. Labelnya berisi peran relasi dan kardinalitasnya, misalnya "Ditugaskan (1 ke N)" atau "Diverifikasi (maks. 1)".
- Di halaman konseptual, kardinalitas ditulis di setiap ujung garis (1, 0..1, N). Panah di kedua ujung berarti relasi banyak-ke-banyak; tabel penghubungnya ada di ERD logis.
- `nama?` berarti kolom boleh kosong (NULL).
- `→ tabel` menandai FK ke tabel di halaman lain, termasuk kolom pencatat ke `users`; garisnya tidak digambar.
- `↺ relasi diri` menandai FK ke tabel itu sendiri.

Model ERD dicocokkan otomatis dengan migrasi: 50 tabel, 437 kolom, 97 foreign key, tanpa selisih.

**Wireframe.** Wireframe bersifat low-fidelity: kotak dan garis abu-abu mewakili isi. Nomor hitam pada gambar dijelaskan di panel kanan. Menu samping mengikuti menu setiap peran di `src/app/app/layout.tsx`.

## Penyimpan data DFD

| Penyimpan | Tabel |
| --- | --- |
| D1 Akun Pengguna | users, roles (identitas login di auth.users milik Supabase Auth) |
| D2 Data Induk | buildings, rooms, facility_categories, facilities, service_domains, ticket_categories, vendors, technicians, technician_buildings, technician_ticket_categories, service_settings, priority_targets |
| D3 Tiket & Penanganan | tickets, ticket_assignments, work_logs, resolutions, verifications, ticket_comments, ticket_status_histories, ticket_followers, ticket_feedback |
| D4 Lampiran & Berkas | attachments, bucket Storage ticket-attachments dan profile-avatars |
| D5 Kesiapan Ruang | readiness_templates, readiness_template_items, room_readiness_templates, room_readiness_checks, room_readiness_results, readiness_issue_tickets |
| D6 Booking | bookable_resources, resource_features, bookable_resource_features, resource_availability_rules, resource_blackouts, bookings, booking_histories |
| D7 Peminjaman & Aset | equipment_types, equipment_assets, loan_requests, loan_request_items, loan_allocations, loan_events, loan_issue_tickets |
| D8 Notifikasi & Push | notifications, push_subscriptions, push_deliveries |
| D9 Log Audit | activity_logs |
| D10 Kontrol Permintaan | idempotency_keys, rate_limit_buckets |

ERD di bagian 12.4–12.5 [PRD](../PRD_FixFlow_Campus.md) adalah rancangan awal MVP. Rancangan itu belum memuat kesiapan ruang, booking, peminjaman, Web Push, pengikut, dan penilaian. Rancangan itu juga masih mencantumkan `sla_rules` dan `duplicate_of_ticket_id` yang tidak diimplementasikan. Untuk skema yang berlaku, gunakan diagram di folder ini.
