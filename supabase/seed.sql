-- Hanya data referensi fiktif. Akun dibuat oleh skrip bootstrap Auth agar ID profil
-- selalu sama dengan auth.users dan kredensial tidak pernah masuk Git.
insert into app.buildings (id, code, name) values
  ('10000000-0000-4000-8000-000000000001', 'A', 'Gedung A'),
  ('10000000-0000-4000-8000-000000000002', 'B', 'Gedung B'),
  ('10000000-0000-4000-8000-000000000003', 'TULT', 'TULT'),
  ('10000000-0000-4000-8000-000000000004', 'GKU', 'GKU'),
  ('10000000-0000-4000-8000-000000000005', 'C', 'Gedung C'),
  ('10000000-0000-4000-8000-000000000006', 'D', 'Gedung D'),
  ('10000000-0000-4000-8000-000000000007', 'E', 'Gedung E')
on conflict (id) do update set code = excluded.code, name = excluded.name, is_active = true;

insert into app.rooms (id, building_id, code, name) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'A-101', 'Ruang Kuliah A-101'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'A-LORONG-1', 'Lorong Lantai 1'),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 'B-LAYANAN', 'Ruang Layanan'),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000003', 'TULT-UMUM', 'Area Umum TULT'),
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000004', 'GKU-UMUM', 'Area Umum GKU'),
  ('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000005', 'C-UMUM', 'Area Umum Gedung C'),
  ('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000006', 'D-UMUM', 'Area Umum Gedung D'),
  ('20000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000007', 'E-UMUM', 'Area Umum Gedung E')
on conflict (id) do update
set building_id = excluded.building_id, code = excluded.code, name = excluded.name, is_active = true;

insert into app.room_readiness_templates (room_id, template_id)
select room.id, '81000000-0000-4000-8000-000000000001'
from app.rooms room
where room.is_active
on conflict do nothing;

insert into app.bookable_resources (id, room_id, code, name, resource_type, capacity)
values ('84000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001', 'BOOK-A-101', 'Ruang Kuliah A-101', 'ROOM', 35)
on conflict (id) do nothing;

insert into app.bookable_resource_features (resource_id, feature_id) values
  ('84000000-0000-4000-8000-000000000003', '83000000-0000-4000-8000-000000000001'),
  ('84000000-0000-4000-8000-000000000003', '83000000-0000-4000-8000-000000000002')
on conflict do nothing;

insert into app.resource_availability_rules (resource_id, day_of_week, opens_at, closes_at)
select '84000000-0000-4000-8000-000000000003', day_number, time '07:00', time '21:00'
from generate_series(1, 6) day_number
on conflict (resource_id, day_of_week) do nothing;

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
