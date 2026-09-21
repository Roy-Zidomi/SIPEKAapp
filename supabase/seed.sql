-- Hanya data referensi fiktif. Akun dibuat oleh skrip bootstrap Auth agar ID profil
-- selalu sama dengan auth.users dan kredensial tidak pernah masuk Git.
insert into app.buildings (id, code, name) values
  ('10000000-0000-4000-8000-000000000001', 'GEDUNG-A', 'Gedung Akademik A'),
  ('10000000-0000-4000-8000-000000000002', 'GEDUNG-B', 'Gedung Layanan B')
on conflict (id) do nothing;

insert into app.rooms (id, building_id, code, name) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'A-101', 'Ruang Kuliah A-101'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'A-LORONG-1', 'Lorong Lantai 1'),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 'B-LAYANAN', 'Ruang Layanan')
on conflict (id) do nothing;

insert into app.facility_categories (id, code, name) values
  ('30000000-0000-4000-8000-000000000001', 'PENDINGIN', 'Pendingin Ruangan'),
  ('30000000-0000-4000-8000-000000000002', 'PENERANGAN', 'Penerangan'),
  ('30000000-0000-4000-8000-000000000003', 'SANITASI', 'Sanitasi')
on conflict (id) do nothing;

insert into app.ticket_categories (id, code, name) values
  ('40000000-0000-4000-8000-000000000001', 'MEKANIKAL', 'Gangguan Mekanikal'),
  ('40000000-0000-4000-8000-000000000002', 'ELEKTRIKAL', 'Gangguan Elektrikal'),
  ('40000000-0000-4000-8000-000000000003', 'BANGUNAN', 'Kerusakan Bangunan')
on conflict (id) do nothing;

insert into app.facilities (id, room_id, facility_category_id, asset_code, name) values
  ('50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'AC-A101-01', 'AC Ruang A-101'),
  ('50000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'LAMPU-A-L1-01', 'Lampu Lorong A Lantai 1')
on conflict (id) do nothing;

insert into app.vendors (id, code, name, service_description) values
  ('60000000-0000-4000-8000-000000000001', 'VENDOR-DEMO', 'Mitra Teknik Demo', 'Data fiktif untuk pengujian alur eksternal.')
on conflict (id) do nothing;

insert into app.technicians (id, name, type, vendor_id, specialty) values
  ('70000000-0000-4000-8000-000000000001', 'Teknisi Eksternal Demo', 'EXTERNAL', '60000000-0000-4000-8000-000000000001', 'Pendingin ruangan')
on conflict (id) do nothing;
