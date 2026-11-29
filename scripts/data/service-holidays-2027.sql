-- Hari libur nasional dan cuti bersama 2027 for Layanan > Hari libur layanan.
--
-- Source: Keputusan Bersama Menteri Agama, Menteri Ketenagakerjaan, dan Menteri
-- Pendayagunaan Aparatur Negara dan Reformasi Birokrasi Nomor 1205 Tahun 2026,
-- Nomor 3 Tahun 2026, dan Nomor 2 Tahun 2026 tentang Hari Libur Nasional dan
-- Cuti Bersama Tahun 2027, signed on 15 September 2026 and published by Kemenko
-- PMK and Setneg: 18 national holidays and 8 days of collective leave. Seven of
-- the dates fall on a Saturday or Sunday and do not change the working-day count.
--
-- Run it once per environment, for example against the linked cloud project:
--   npx supabase db query --linked -f scripts/data/service-holidays-2027.sql
-- Running it again is safe: a date that is already recorded, by an Admin or by
-- an earlier run, keeps its entry, and only the dates this run adds are audited.
--
-- created_by must name a user, so the earliest active Admin stands for the
-- import; without one the insert fails and nothing is written. The audit rows
-- carry no actor, which the activity log shows as "Sistem", and name the SKB.
with official (holiday_date, name) as (
  values
    (date '2027-01-01', 'Tahun Baru 2027 Masehi'),
    (date '2027-01-05', 'Isra Mikraj Nabi Muhammad SAW 1448 Hijriah'),
    (date '2027-02-05', 'Cuti bersama Tahun Baru Imlek 2578 Kongzili'),
    (date '2027-02-06', 'Tahun Baru Imlek 2578 Kongzili'),
    (date '2027-03-08', 'Hari Suci Nyepi (Tahun Baru Saka 1949)'),
    (date '2027-03-09', 'Cuti bersama Idulfitri 1448 Hijriah'),
    (date '2027-03-10', 'Idulfitri 1448 Hijriah'),
    (date '2027-03-11', 'Idulfitri 1448 Hijriah'),
    (date '2027-03-12', 'Cuti bersama Idulfitri 1448 Hijriah'),
    (date '2027-03-15', 'Cuti bersama Idulfitri 1448 Hijriah'),
    (date '2027-03-25', 'Cuti bersama Wafat Yesus Kristus'),
    (date '2027-03-26', 'Wafat Yesus Kristus'),
    (date '2027-03-28', 'Kebangkitan Yesus Kristus (Paskah)'),
    (date '2027-05-01', 'Hari Buruh Internasional'),
    (date '2027-05-06', 'Kenaikan Yesus Kristus'),
    (date '2027-05-17', 'Iduladha 1448 Hijriah'),
    (date '2027-05-18', 'Cuti bersama Iduladha 1448 Hijriah'),
    (date '2027-05-19', 'Cuti bersama Hari Raya Waisak 2571 BE'),
    (date '2027-05-20', 'Hari Raya Waisak 2571 BE'),
    (date '2027-06-01', 'Hari Lahir Pancasila'),
    (date '2027-06-06', '1 Muharam Tahun Baru Islam 1449 Hijriah'),
    (date '2027-08-15', 'Maulid Nabi Muhammad SAW'),
    (date '2027-08-17', 'Proklamasi Kemerdekaan'),
    (date '2027-12-24', 'Cuti bersama Kelahiran Yesus Kristus (Natal)'),
    (date '2027-12-25', 'Kelahiran Yesus Kristus (Natal)'),
    (date '2027-12-26', 'Isra Mikraj Nabi Muhammad SAW 1449 Hijriah')
),
admin as (
  select u.id
  from app.users u
  join app.roles r on r.id = u.role_id
  where r.code = 'ADMIN' and u.is_active
  order by u.created_at, u.id
  limit 1
),
added as (
  insert into app.service_holidays (holiday_date, name, created_by)
  select official.holiday_date, official.name, (select id from admin)
  from official
  on conflict (holiday_date) do nothing
  returning holiday_date, name
),
batch as materialized (
  select gen_random_uuid() as request_id
),
audited as (
  insert into app.activity_logs (action, resource_type, resource_id, safe_changes, request_id)
  select 'SERVICE_HOLIDAY_ADDED', 'service_settings', to_char(added.holiday_date, 'YYYY-MM-DD'),
    jsonb_build_object(
      'holiday_date', to_char(added.holiday_date, 'YYYY-MM-DD'),
      'name', added.name,
      'source', 'SKB 3 Menteri Nomor 1205, 3, 2 Tahun 2026'),
    batch.request_id
  from added
  cross join batch
  returning resource_id
)
select
  (select count(*) from official) as listed,
  (select count(*) from added) as added,
  (select count(*) from audited) as audited;
