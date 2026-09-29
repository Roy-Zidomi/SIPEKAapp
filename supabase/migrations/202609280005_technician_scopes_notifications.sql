begin;

-- Daftar gedung operasional kampus. ID Gedung A dan B dipertahankan agar
-- relasi ruangan/ticket yang sudah ada tidak berubah.
update app.buildings
set code = 'A', name = 'Gedung A', is_active = true
where id = '10000000-0000-4000-8000-000000000001';

update app.buildings
set code = 'B', name = 'Gedung B', is_active = true
where id = '10000000-0000-4000-8000-000000000002';

insert into app.buildings (id, code, name, is_active) values
  ('10000000-0000-4000-8000-000000000001', 'A', 'Gedung A', true),
  ('10000000-0000-4000-8000-000000000002', 'B', 'Gedung B', true),
  ('10000000-0000-4000-8000-000000000003', 'TULT', 'TULT', true),
  ('10000000-0000-4000-8000-000000000004', 'GKU', 'GKU', true),
  ('10000000-0000-4000-8000-000000000005', 'C', 'Gedung C', true),
  ('10000000-0000-4000-8000-000000000006', 'D', 'Gedung D', true),
  ('10000000-0000-4000-8000-000000000007', 'E', 'Gedung E', true)
on conflict (id) do update
set code = excluded.code,
    name = excluded.name,
    is_active = excluded.is_active;

-- Area umum membuat setiap gedung langsung dapat dipilih saat melapor.
-- Admin tetap dapat menambahkan ruangan yang lebih rinci kemudian.
insert into app.rooms (id, building_id, code, name, is_active) values
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000003', 'TULT-UMUM', 'Area Umum TULT', true),
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000004', 'GKU-UMUM', 'Area Umum GKU', true),
  ('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000005', 'C-UMUM', 'Area Umum Gedung C', true),
  ('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000006', 'D-UMUM', 'Area Umum Gedung D', true),
  ('20000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000007', 'E-UMUM', 'Area Umum Gedung E', true)
on conflict (id) do update
set building_id = excluded.building_id,
    code = excluded.code,
    name = excluded.name,
    is_active = excluded.is_active;

create table app.technician_buildings (
  technician_id uuid not null references app.technicians(id) on update restrict on delete cascade,
  building_id uuid not null references app.buildings(id) on update restrict on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  primary key (technician_id, building_id)
);
create index technician_buildings_building_idx on app.technician_buildings (building_id, technician_id);

create table app.technician_ticket_categories (
  technician_id uuid not null references app.technicians(id) on update restrict on delete cascade,
  ticket_category_id uuid not null references app.ticket_categories(id) on update restrict on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  primary key (technician_id, ticket_category_id)
);
create index technician_categories_category_idx
  on app.technician_ticket_categories (ticket_category_id, technician_id);

create function app.validate_technician_scope() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if not exists (
    select 1 from app.technicians technician
    where technician.id = new.technician_id and technician.type = 'INTERNAL'
  ) then
    raise exception using errcode = '23514', message = 'Scope is only valid for internal technicians';
  end if;
  return new;
end
$$;

create trigger technician_buildings_validate
  before insert or update on app.technician_buildings
  for each row execute function app.validate_technician_scope();
create trigger technician_categories_validate
  before insert or update on app.technician_ticket_categories
  for each row execute function app.validate_technician_scope();

-- Pertahankan akses teknisi yang sudah pernah ditugaskan sebelum fitur scope ada.
insert into app.technician_buildings (technician_id, building_id)
select distinct assignment.internal_technician_id, room.building_id
from app.ticket_assignments assignment
join app.tickets ticket on ticket.id = assignment.ticket_id
join app.rooms room on room.id = ticket.room_id
where assignment.handler_type = 'INTERNAL'
on conflict do nothing;

insert into app.technician_ticket_categories (technician_id, ticket_category_id)
select distinct assignment.internal_technician_id, ticket.category_id
from app.ticket_assignments assignment
join app.tickets ticket on ticket.id = assignment.ticket_id
where assignment.handler_type = 'INTERNAL' and ticket.category_id is not null
on conflict do nothing;

create table app.notifications (
  id uuid primary key default extensions.gen_random_uuid(),
  recipient_id uuid not null references app.users(id) on update restrict on delete restrict,
  ticket_id uuid not null references app.tickets(id) on update restrict on delete restrict,
  assignment_id uuid not null unique references app.ticket_assignments(id) on update restrict on delete restrict,
  type varchar(32) not null default 'ASSIGNMENT',
  title varchar(160) not null check (length(btrim(title)) between 3 and 160),
  body text not null check (length(btrim(body)) between 3 and 1000),
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  constraint notifications_type_check check (type in ('ASSIGNMENT')),
  constraint notifications_read_check check (is_read = (read_at is not null))
);
create index notifications_recipient_idx on app.notifications (recipient_id, is_read, created_at desc);

create function app.protect_notification() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if new.recipient_id <> old.recipient_id
    or new.ticket_id <> old.ticket_id
    or new.assignment_id <> old.assignment_id
    or new.type <> old.type
    or new.title <> old.title
    or new.body <> old.body
    or new.created_at <> old.created_at then
    raise exception using errcode = '23000', message = 'Notification identity is immutable';
  end if;
  if old.is_read and not new.is_read then
    raise exception using errcode = '23000', message = 'Read notification cannot be marked unread';
  end if;
  return new;
end
$$;
create trigger notifications_protect
  before update on app.notifications
  for each row execute function app.protect_notification();

-- Validasi assignment menggunakan gedung dan kategori ticket, sehingga request
-- API yang dimanipulasi tetap tidak dapat memilih teknisi di luar scope.
create or replace function app.validate_assignment() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare person_vendor uuid;
begin
  if tg_op = 'INSERT'
    or new.handler_type is distinct from old.handler_type
    or new.internal_technician_id is distinct from old.internal_technician_id
    or new.vendor_id is distinct from old.vendor_id
    or new.external_technician_id is distinct from old.external_technician_id
    or new.ticket_id is distinct from old.ticket_id then

    if new.handler_type = 'INTERNAL' and not exists (
      select 1
      from app.technicians technician
      join app.technician_buildings technician_building
        on technician_building.technician_id = technician.id
      join app.technician_ticket_categories technician_category
        on technician_category.technician_id = technician.id
      join app.tickets ticket on ticket.id = new.ticket_id
      join app.rooms room on room.id = ticket.room_id
      where technician.id = new.internal_technician_id
        and technician.type = 'INTERNAL'
        and technician.is_active
        and technician_building.building_id = room.building_id
        and technician_category.ticket_category_id = ticket.category_id
    ) then
      raise exception using errcode = '23514', message = 'Internal technician does not match ticket building and category';
    end if;

    if new.handler_type = 'EXTERNAL' then
      if not exists (select 1 from app.vendors vendor where vendor.id = new.vendor_id and vendor.is_active) then
        raise exception using errcode = '23514', message = 'Invalid active vendor';
      end if;
      if new.external_technician_id is not null then
        select technician.vendor_id into person_vendor
        from app.technicians technician
        where technician.id = new.external_technician_id
          and technician.type = 'EXTERNAL'
          and technician.is_active;
        if person_vendor is distinct from new.vendor_id then
          raise exception using errcode = '23514', message = 'External technician does not belong to assignment vendor';
        end if;
      end if;
    end if;
  end if;

  if new.previous_assignment_id is not null and (
    tg_op = 'INSERT' or new.previous_assignment_id is distinct from old.previous_assignment_id
  ) and not exists (
    select 1 from app.ticket_assignments previous
    where previous.id = new.previous_assignment_id
      and previous.ticket_id = new.ticket_id
      and previous.assigned_at <= new.assigned_at
  ) then
    raise exception using errcode = '23514', message = 'Previous assignment must belong to the same ticket';
  end if;
  return new;
end
$$;

revoke all on function app.validate_technician_scope() from public, anon, authenticated;
revoke all on function app.protect_notification() from public, anon, authenticated;

alter table app.technician_buildings enable row level security;
alter table app.technician_ticket_categories enable row level security;
alter table app.notifications enable row level security;

create policy technician_buildings_read on app.technician_buildings for select to fixflow_runtime
  using (
    app.current_actor_role() in ('COORDINATOR', 'ADMIN')
    or exists (
      select 1 from app.technicians technician
      where technician.id = technician_id and technician.user_id = app.current_actor_id()
    )
  );
create policy technician_categories_read on app.technician_ticket_categories for select to fixflow_runtime
  using (
    app.current_actor_role() in ('COORDINATOR', 'ADMIN')
    or exists (
      select 1 from app.technicians technician
      where technician.id = technician_id and technician.user_id = app.current_actor_id()
    )
  );
create policy technician_buildings_admin_write on app.technician_buildings for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');
create policy technician_categories_admin_write on app.technician_ticket_categories for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');

create policy notifications_recipient_read on app.notifications for select to fixflow_runtime
  using (recipient_id = app.current_actor_id());
create policy notifications_recipient_update on app.notifications for update to fixflow_runtime
  using (recipient_id = app.current_actor_id())
  with check (recipient_id = app.current_actor_id());
create policy notifications_coordinator_create on app.notifications for insert to fixflow_runtime
  with check (
    app.current_actor_role() = 'COORDINATOR'
    and exists (
      select 1
      from app.ticket_assignments assignment
      join app.technicians technician on technician.id = assignment.internal_technician_id
      where assignment.id = assignment_id
        and assignment.ticket_id = ticket_id
        and technician.user_id = recipient_id
    )
  );

grant select, insert, delete on app.technician_buildings, app.technician_ticket_categories to fixflow_runtime;
grant select, insert, update on app.notifications to fixflow_runtime;

commit;
