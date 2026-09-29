begin;

create table app.service_domains (
  id uuid primary key default extensions.gen_random_uuid(),
  code varchar(40) not null unique,
  name varchar(120) not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint service_domains_code_check check (code in ('FACILITY', 'IT_SUPPORT', 'LEARNING_SUPPORT')),
  constraint service_domains_text_check check (length(btrim(name)) between 2 and 120)
);

create trigger service_domains_set_updated_at
  before update on app.service_domains
  for each row execute function app.set_updated_at();

insert into app.service_domains (id, code, name, description) values
  ('d0000000-0000-4000-8000-000000000001', 'FACILITY', 'Fasilitas', 'Kerusakan fasilitas fisik kampus.'),
  ('d0000000-0000-4000-8000-000000000002', 'IT_SUPPORT', 'Teknologi Informasi', 'Akun, jaringan, dan layanan digital kampus.'),
  ('d0000000-0000-4000-8000-000000000003', 'LEARNING_SUPPORT', 'Teknologi Pembelajaran', 'Perangkat dan software pendukung pembelajaran.')
on conflict (id) do update set
  code = excluded.code,
  name = excluded.name,
  description = excluded.description,
  is_active = true;

alter table app.ticket_categories
  add column service_domain_id uuid references app.service_domains(id) on update restrict on delete restrict,
  add column requires_location boolean not null default true,
  add column requires_building_scope boolean not null default true;

update app.ticket_categories
set service_domain_id = 'd0000000-0000-4000-8000-000000000001'
where service_domain_id is null;

alter table app.ticket_categories alter column service_domain_id set not null;
create index ticket_categories_domain_active_idx
  on app.ticket_categories (service_domain_id, is_active, name);

insert into app.ticket_categories
  (id, code, name, service_domain_id, requires_location, requires_building_scope)
values
  ('40000000-0000-4000-8000-000000000004', 'WIFI', 'Jaringan Wi-Fi', 'd0000000-0000-4000-8000-000000000002', true, true),
  ('40000000-0000-4000-8000-000000000005', 'AKUN_KAMPUS', 'Akun Kampus', 'd0000000-0000-4000-8000-000000000002', false, false),
  ('40000000-0000-4000-8000-000000000006', 'LMS', 'Learning Management System', 'd0000000-0000-4000-8000-000000000002', false, false),
  ('40000000-0000-4000-8000-000000000007', 'SOFTWARE_LAB', 'Software Laboratorium', 'd0000000-0000-4000-8000-000000000003', true, true),
  ('40000000-0000-4000-8000-000000000008', 'PERANGKAT_BELAJAR', 'Perangkat Pembelajaran', 'd0000000-0000-4000-8000-000000000003', true, true)
on conflict (id) do update set
  name = excluded.name,
  service_domain_id = excluded.service_domain_id,
  requires_location = excluded.requires_location,
  requires_building_scope = excluded.requires_building_scope,
  is_active = true;

alter table app.tickets
  add column service_domain_id uuid references app.service_domains(id) on update restrict on delete restrict,
  add column origin_type varchar(20) not null default 'USER';

update app.tickets
set service_domain_id = 'd0000000-0000-4000-8000-000000000001',
    version = version + 1
where service_domain_id is null;

alter table app.tickets
  alter column service_domain_id set not null,
  alter column service_domain_id set default 'd0000000-0000-4000-8000-000000000001',
  alter column room_id drop not null,
  add constraint tickets_origin_type_check check (origin_type in ('USER', 'READINESS', 'LOAN'));

create index tickets_domain_queue_idx
  on app.tickets (service_domain_id, status, priority, submitted_at desc);

create or replace function app.validate_ticket() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare
  category_domain uuid;
  category_requires_location boolean;
  domain_code text;
begin
  select code into domain_code
  from app.service_domains
  where id = new.service_domain_id and is_active;

  if domain_code is null then
    raise exception using errcode = '23514', message = 'Ticket service domain is inactive or invalid';
  end if;

  if new.category_id is not null then
    select service_domain_id, requires_location
      into category_domain, category_requires_location
    from app.ticket_categories
    where id = new.category_id and is_active;

    if category_domain is distinct from new.service_domain_id then
      raise exception using errcode = '23514', message = 'Ticket category does not belong to service domain';
    end if;
  elsif domain_code <> 'FACILITY' then
    raise exception using errcode = '23514', message = 'Helpdesk ticket requires a category';
  end if;

  if (coalesce(category_requires_location, domain_code = 'FACILITY')) and new.room_id is null then
    raise exception using errcode = '23514', message = 'Ticket category requires a room';
  end if;

  if new.facility_id is not null and (
    new.room_id is null or not exists (
      select 1 from app.facilities facility
      where facility.id = new.facility_id and facility.room_id = new.room_id
    )
  ) then
    raise exception using errcode = '23514', message = 'Facility does not belong to ticket room';
  end if;

  if new.related_ticket_id is not null and not exists (
    select 1 from app.tickets ticket
    where ticket.id = new.related_ticket_id and ticket.reporter_id = new.reporter_id
  ) then
    raise exception using errcode = '23514', message = 'Related ticket must belong to the same reporter';
  end if;
  return new;
end
$$;

create or replace function app.validate_assignment() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare
  person_vendor uuid;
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
      join app.technician_ticket_categories technician_category
        on technician_category.technician_id = technician.id
      join app.tickets ticket on ticket.id = new.ticket_id
      join app.ticket_categories category on category.id = ticket.category_id
      where technician.id = new.internal_technician_id
        and technician.type = 'INTERNAL'
        and technician.is_active
        and technician_category.ticket_category_id = ticket.category_id
        and (
          not category.requires_building_scope
          or (
            ticket.room_id is not null
            and exists (
              select 1
              from app.rooms room
              join app.technician_buildings technician_building
                on technician_building.building_id = room.building_id
              where room.id = ticket.room_id
                and technician_building.technician_id = technician.id
            )
          )
        )
    ) then
      raise exception using errcode = '23514', message = 'Internal technician does not match ticket routing scope';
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

alter table app.notifications
  alter column ticket_id drop not null,
  alter column assignment_id drop not null,
  add column resource_type varchar(24) not null default 'TICKET',
  add column resource_id uuid,
  add column action_url text,
  add column event_key varchar(180);

update app.notifications
set resource_id = ticket_id,
    action_url = '/app/tickets/' || ticket_id::text,
    event_key = 'ASSIGNMENT:' || assignment_id::text
where resource_id is null;

alter table app.notifications
  alter column resource_id set not null,
  alter column action_url set not null,
  alter column event_key set not null,
  drop constraint notifications_assignment_id_key,
  drop constraint notifications_type_check,
  add constraint notifications_type_check check (type in (
    'ASSIGNMENT', 'TICKET_UPDATE', 'READINESS_ALERT', 'BOOKING_SUBMITTED',
    'BOOKING_DECISION', 'LOAN_SUBMITTED', 'LOAN_UPDATE'
  )),
  add constraint notifications_resource_type_check check (resource_type in ('TICKET', 'READINESS', 'BOOKING', 'LOAN')),
  add constraint notifications_assignment_shape_check check (
    (type = 'ASSIGNMENT' and ticket_id is not null and assignment_id is not null and resource_type = 'TICKET')
    or type <> 'ASSIGNMENT'
  ),
  add constraint notifications_event_key_key unique (recipient_id, event_key);

create index notifications_resource_idx
  on app.notifications (resource_type, resource_id, created_at desc);

create or replace function app.protect_notification() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if new.recipient_id is distinct from old.recipient_id
    or new.ticket_id is distinct from old.ticket_id
    or new.assignment_id is distinct from old.assignment_id
    or new.resource_type is distinct from old.resource_type
    or new.resource_id is distinct from old.resource_id
    or new.type is distinct from old.type
    or new.title is distinct from old.title
    or new.body is distinct from old.body
    or new.action_url is distinct from old.action_url
    or new.event_key is distinct from old.event_key
    or new.created_at is distinct from old.created_at then
    raise exception using errcode = '23000', message = 'Notification identity is immutable';
  end if;
  if old.is_read and not new.is_read then
    raise exception using errcode = '23000', message = 'Read notification cannot be marked unread';
  end if;
  return new;
end
$$;

alter table app.service_domains enable row level security;

create policy service_domains_read on app.service_domains for select to fixflow_runtime
  using (is_active or app.current_actor_role() = 'ADMIN');
create policy service_domains_admin_write on app.service_domains for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN')
  with check (app.current_actor_role() = 'ADMIN');

grant select, insert, update on app.service_domains to fixflow_runtime;

commit;
