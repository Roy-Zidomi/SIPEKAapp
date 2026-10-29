# Diagram DFD & ERD SIPEKA Campus

Dua diagram, masing-masing dalam satu file, digambar dari kode yang berjalan per 29 Oktober 2026: skema dari `supabase/migrations` 001–025, alur dari `src/modules` dan `src/app/api`. PNG cocok untuk dilihat dan dibagikan; SVG adalah versi vektor dengan font tersemat yang tetap tajam saat diperbesar atau dicetak besar.

| File | Isi |
| --- | --- |
| [erd-sipeka-campus](erd-sipeka-campus.png) ([SVG](erd-sipeka-campus.svg)) | ERD lengkap: 50 tabel dengan seluruh kolomnya, dikelompokkan per domain, notasi crow's foot. |
| [dfd-sipeka-campus](dfd-sipeka-campus.png) ([SVG](dfd-sipeka-campus.svg)) | DFD lengkap dalam satu poster: Diagram Konteks, Level 1, dan Level 2 untuk proses 3.0–8.0, notasi Gane & Sarson. |

## Cara membaca ERD

- `PK` primary key, `FK` foreign key, `UQ` unik, tanda `?` setelah tipe berarti kolom boleh NULL.
- Garis menghubungkan baris kolom FK ke tabel induknya; ujung garis menunjukkan kardinalitas (tepat satu, nol atau satu, nol atau banyak, satu atau banyak).
- Kolom yang merujuk ke `users` diberi tanda `→ users` dan garisnya tidak digambar, karena hampir semua tabel mencatat pembuat atau pemutusnya.
- Model ERD dicocokkan otomatis dengan migrasi: 50 tabel, 437 kolom, 97 foreign key, tanpa selisih kolom, FK, PK maupun nullability.

## Cara membaca DFD

- Kotak = entitas eksternal, kotak bersudut tumpul bernomor = proses, kotak terbuka di kanan = penyimpan data.
- Pada Level 1 dan Level 2, entitas dan penyimpan data digambar ulang di setiap proses yang memakainya dan diberi tanda duplikat (garis miring di sudut entitas, garis ganda di kiri penyimpan), sehingga setiap aliran berupa garis lurus.
- Proses 1.0, 2.0 dan 9.0 tidak diturunkan ke Level 2 karena seluruh alirannya sudah terlihat di Level 1.

Penyimpan data DFD menunjuk tabel berikut:

| Penyimpan | Tabel |
| --- | --- |
| D1 Akun Pengguna | users, roles (identitas login di auth.users milik Supabase Auth) |
| D2 Data Induk & Konfigurasi | buildings, rooms, facility_categories, facilities, service_domains, ticket_categories, vendors, technicians, technician_buildings, technician_ticket_categories, service_settings, priority_targets |
| D3 Tiket & Penanganan | tickets, ticket_assignments, work_logs, resolutions, verifications, ticket_comments, ticket_status_histories, ticket_followers, ticket_feedback |
| D4 Lampiran & Berkas | attachments, bucket Storage ticket-attachments dan profile-avatars |
| D5 Kesiapan Ruang | readiness_templates, readiness_template_items, room_readiness_templates, room_readiness_checks, room_readiness_results, readiness_issue_tickets |
| D6 Booking | bookable_resources, resource_features, bookable_resource_features, resource_availability_rules, resource_blackouts, bookings, booking_histories |
| D7 Peminjaman & Aset | equipment_types, equipment_assets, loan_requests, loan_request_items, loan_allocations, loan_events, loan_issue_tickets |
| D8 Notifikasi & Push | notifications, push_subscriptions, push_deliveries |
| D9 Log Audit | activity_logs |
| D10 Kontrol Permintaan | idempotency_keys, rate_limit_buckets |

ERD di bagian 12.4–12.5 [PRD](../PRD_FixFlow_Campus.md) adalah rancangan awal MVP. Rancangan itu belum memuat domain kesiapan ruang, booking, peminjaman, Web Push, pengikut dan penilaian, serta masih mencantumkan `sla_rules` dan `duplicate_of_ticket_id` yang tidak diimplementasikan. Target waktu kini memakai `priority_targets` dan snapshot `tickets.target_due_at`. Untuk skema yang berlaku, gunakan diagram di folder ini.
