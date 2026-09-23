# Backup dan restore

Free tier tidak dianggap sebagai backup. Jalankan prosedur ini dari mesin tepercaya dengan `DATABASE_MIGRATION_URL`; jangan menyimpan secret atau dump di repository.

## Backup

1. Buat logical dump schema `app`, data `app`, serta record Auth sesuai prosedur resmi Supabase yang berlaku.
2. Ekspor daftar object bucket `ticket-attachments` beserta `storage_key`, checksum, ukuran, dan attachment ID. Ekspor juga object bucket `profile-avatars` beserta path pemilik, checksum, dan ukuran.
3. Unduh object privat melalui kredensial administratif ke penyimpanan terenkripsi.
4. Catat commit Git, versi migration, waktu UTC, jumlah row tiap tabel, dan jumlah/total byte object.
5. Batasi retensi serta pemegang akses sesuai keputusan tata kelola pilot.

## Restore drill

1. Buat project/stack lokal terpisah; jangan menguji restore di produksi.
2. Terapkan migration dari Git, lalu pulihkan data dengan pemeriksaan FK aktif.
3. Pulihkan identitas Auth dengan prosedur penyedia. Jangan berasumsi password atau session ikut dari dump schema `app`.
4. Unggah object ke bucket privat menggunakan key yang sama dan cocokkan checksum.
5. Validasi jumlah row/object, mapping `auth.users.id = app.users.id`, tidak ada attachment `LINKED` yang object-nya hilang, dan setiap `avatar_path` memiliki object yang sesuai.
6. Uji login keempat role, pembacaan ticket berizin, satu signed URL lampiran, satu signed URL foto profil, dan satu alur resolusi-verifikasi.
7. Catat waktu pemulihan, selisih data, kegagalan, serta tindakan koreksi.

Restore baru dinyatakan lulus bila data lintas Auth/domain/Storage konsisten; keberhasilan `pg_restore` saja tidak cukup.
