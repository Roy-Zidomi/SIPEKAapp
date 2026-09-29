begin;

create extension if not exists btree_gist with schema extensions;

create table app.bookable_resources (
  id uuid primary key default extensions.gen_random_uuid(),
  room_id uuid not null unique references app.rooms(id) on update restrict on delete restrict,
  code varchar(80) not null unique,
  name varchar(160) not null,
  resource_type varchar(16) not null default 'ROOM',
  description text,
  capacity integer not null check (capacity between 1 and 1000),
  min_duration_minutes integer not null default 30 check (min_duration_minutes between 15 and 1440),
  max_duration_minutes integer not null default 240 check (max_duration_minutes between 30 and 10080),
  lead_time_minutes integer not null default 60 check (lead_time_minutes between 0 and 43200),
  cancellation_cutoff_minutes integer not null default 120 check (cancellation_cutoff_minutes between 0 and 10080),
  check_in_before_minutes integer not null default 30 check (check_in_before_minutes between 0 and 240),
  check_in_after_minutes integer not null default 15 check (check_in_after_minutes between 0 and 240),
  is_active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint bookable_resources_type_check check (resource_type in ('ROOM', 'LAB')),
  constraint bookable_resources_duration_check check (min_duration_minutes <= max_duration_minutes),
  constraint bookable_resources_text_check check (
    length(btrim(code)) between 2 and 80 and length(btrim(name)) between 2 and 160
  )
);

create table app.resource_features (
  id uuid primary key default extensions.gen_random_uuid(),
  code varchar(80) not null unique,
  name varchar(160) not null,
  is_active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  constraint resource_features_text_check check (
    length(btrim(code)) between 2 and 80 and length(btrim(name)) between 2 and 160
  )
);

create table app.bookable_resource_features (
  resource_id uuid not null references app.bookable_resources(id) on update restrict on delete restrict,
  feature_id uuid not null references app.resource_features(id) on update restrict on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  primary key (resource_id, feature_id)
);

create table app.resource_availability_rules (
  id uuid primary key default extensions.gen_random_uuid(),
  resource_id uuid not null references app.bookable_resources(id) on update restrict on delete restrict,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  opens_at time not null,
  closes_at time not null,
  is_active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  unique (resource_id, day_of_week),
  constraint resource_availability_hours_check check (closes_at > opens_at)
);

create table app.resource_blackouts (
  id uuid primary key default extensions.gen_random_uuid(),
  resource_id uuid not null references app.bookable_resources(id) on update restrict on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text not null check (length(btrim(reason)) between 3 and 1000),
  created_by uuid not null references app.users(id) on update restrict on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  constraint resource_blackouts_period_check check (ends_at > starts_at)
);
create index resource_blackouts_resource_time_idx on app.resource_blackouts (resource_id, starts_at, ends_at);

create table app.bookings (
  id uuid primary key default extensions.gen_random_uuid(),
  resource_id uuid not null references app.bookable_resources(id) on update restrict on delete restrict,
  requester_id uuid not null references app.users(id) on update restrict on delete restrict,
  purpose varchar(500) not null check (length(btrim(purpose)) between 5 and 500),
  participant_count integer not null check (participant_count between 1 and 1000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status varchar(24) not null default 'PENDING_APPROVAL',
  decision_reason text,
  decided_by uuid references app.users(id) on update restrict on delete restrict,
  decided_at timestamptz,
  cancelled_by uuid references app.users(id) on update restrict on delete restrict,
  cancellation_reason text,
  cancelled_at timestamptz,
  checked_in_at timestamptz,
  completed_at timestamptz,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint bookings_period_check check (ends_at > starts_at),
  constraint bookings_status_check check (status in (
    'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'CHECKED_IN', 'COMPLETED', 'NO_SHOW'
  )),
  constraint bookings_decision_shape_check check (
    (status = 'REJECTED' and decided_by is not null and decided_at is not null and length(btrim(decision_reason)) >= 3)
    or (status in ('APPROVED', 'CHECKED_IN', 'COMPLETED', 'NO_SHOW') and decided_by is not null and decided_at is not null)
    or (status in ('PENDING_APPROVAL', 'CANCELLED'))
  ),
  constraint bookings_cancellation_shape_check check (
    (status = 'CANCELLED' and cancelled_by is not null and cancelled_at is not null and length(btrim(cancellation_reason)) >= 3)
    or (status <> 'CANCELLED' and cancelled_by is null and cancelled_at is null and cancellation_reason is null)
  ),
  constraint bookings_check_in_shape_check check (
    (status in ('CHECKED_IN', 'COMPLETED') and checked_in_at is not null)
    or (status not in ('CHECKED_IN', 'COMPLETED') and checked_in_at is null)
  ),
  constraint bookings_completion_shape_check check (
    (status in ('COMPLETED', 'NO_SHOW') and completed_at is not null)
    or (status not in ('COMPLETED', 'NO_SHOW') and completed_at is null)
  )
);
create index bookings_requester_time_idx on app.bookings (requester_id, starts_at desc);
create index bookings_admin_queue_idx on app.bookings (status, starts_at, created_at);
alter table app.bookings add constraint bookings_no_active_overlap
  exclude using gist (
    resource_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('APPROVED', 'CHECKED_IN'));

create table app.booking_histories (
  id uuid primary key default extensions.gen_random_uuid(),
  booking_id uuid not null references app.bookings(id) on update restrict on delete restrict,
  changed_by uuid not null references app.users(id) on update restrict on delete restrict,
  from_status varchar(24),
  to_status varchar(24) not null,
  reason text,
  request_id uuid not null,
  changed_at timestamptz not null default clock_timestamp(),
  constraint booking_histories_from_check check (from_status is null or from_status in (
    'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'CHECKED_IN', 'COMPLETED', 'NO_SHOW'
  )),
  constraint booking_histories_to_check check (to_status in (
    'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'CHECKED_IN', 'COMPLETED', 'NO_SHOW'
  ))
);
create index booking_histories_booking_time_idx on app.booking_histories (booking_id, changed_at, id);

create trigger bookable_resources_set_updated_at before update on app.bookable_resources
  for each row execute function app.set_updated_at();
create trigger bookings_set_updated_at before update on app.bookings
  for each row execute function app.set_updated_at();
create trigger booking_histories_append_only before update or delete on app.booking_histories
  for each row execute function app.reject_mutation();

create function app.validate_booking() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare
  resource_row app.bookable_resources%rowtype;
  duration_minutes numeric;
begin
  select * into resource_row from app.bookable_resources resource where resource.id = new.resource_id;
  if resource_row.id is null or not resource_row.is_active then
    raise exception using errcode = '23514', message = 'Bookable resource is inactive or missing';
  end if;
  duration_minutes := extract(epoch from (new.ends_at - new.starts_at)) / 60;
  if duration_minutes < resource_row.min_duration_minutes or duration_minutes > resource_row.max_duration_minutes then
    raise exception using errcode = '23514', message = 'Booking duration is outside resource policy';
  end if;
  if new.participant_count > resource_row.capacity then
    raise exception using errcode = '23514', message = 'Participant count exceeds resource capacity';
  end if;
  if new.status in ('APPROVED', 'CHECKED_IN') and exists (
    select 1 from app.resource_blackouts blackout
    where blackout.resource_id = new.resource_id
      and tstzrange(blackout.starts_at, blackout.ends_at, '[)') && tstzrange(new.starts_at, new.ends_at, '[)')
  ) then
    raise exception using errcode = '23514', message = 'Booking overlaps a resource blackout';
  end if;
  if new.status in ('APPROVED', 'CHECKED_IN') and not exists (
    select 1
    from app.resource_availability_rules rule
    where rule.resource_id = new.resource_id
      and rule.is_active
      and rule.day_of_week = extract(dow from new.starts_at at time zone coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta'))::integer
      and (new.starts_at at time zone coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta'))::date
        = (new.ends_at at time zone coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta'))::date
      and (new.starts_at at time zone coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta'))::time >= rule.opens_at
      and (new.ends_at at time zone coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta'))::time <= rule.closes_at
  ) then
    raise exception using errcode = '23514', message = 'Booking is outside resource operating hours';
  end if;
  return new;
end
$$;
create trigger bookings_validate before insert or update on app.bookings
  for each row execute function app.validate_booking();

create function app.enforce_booking_transition() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare
  actor_role text;
  valid boolean := false;
begin
  if new.version <> old.version + 1 then
    raise exception using errcode = '40001', message = 'Booking version must increment by exactly one';
  end if;
  if new.resource_id is distinct from old.resource_id
    or new.requester_id is distinct from old.requester_id
    or new.purpose is distinct from old.purpose
    or new.participant_count is distinct from old.participant_count
    or new.starts_at is distinct from old.starts_at
    or new.ends_at is distinct from old.ends_at then
    raise exception using errcode = '23000', message = 'Booking request identity is immutable';
  end if;
  if new.status = old.status then
    raise exception using errcode = '23000', message = 'Booking update requires a status transition';
  end if;

  valid := case old.status
    when 'PENDING_APPROVAL' then new.status in ('APPROVED', 'REJECTED', 'CANCELLED')
    when 'APPROVED' then new.status in ('CHECKED_IN', 'CANCELLED', 'NO_SHOW')
    when 'CHECKED_IN' then new.status = 'COMPLETED'
    else false
  end;
  if not valid then
    raise exception using errcode = '23514', message = 'Invalid booking status transition';
  end if;

  actor_role := app.current_actor_role();
  if actor_role = 'REPORTER' and not (
    (new.requester_id = app.current_actor_id() and new.status = 'CANCELLED')
    or (new.requester_id = app.current_actor_id() and old.status = 'APPROVED' and new.status = 'CHECKED_IN')
  ) then
    raise exception using errcode = '42501', message = 'Reporter cannot perform booking transition';
  elsif actor_role = 'ADMIN' and new.status not in ('APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED', 'NO_SHOW') then
    raise exception using errcode = '42501', message = 'Admin cannot perform booking transition';
  elsif actor_role not in ('REPORTER', 'ADMIN') then
    raise exception using errcode = '42501', message = 'Actor role cannot change booking status';
  end if;
  return new;
end
$$;
create trigger bookings_enforce_transition before update on app.bookings
  for each row execute function app.enforce_booking_transition();

create function app.booking_slot_available(target_resource uuid, target_start timestamptz, target_end timestamptz)
returns boolean
language sql stable security definer
set search_path = pg_catalog, app
as $$
  select target_end > target_start
    and exists (
      select 1 from app.bookable_resources resource
      where resource.id = target_resource and resource.is_active
        and extract(epoch from (target_end - target_start)) / 60 between resource.min_duration_minutes and resource.max_duration_minutes
    )
    and not exists (
      select 1 from app.resource_blackouts blackout
      where blackout.resource_id = target_resource
        and tstzrange(blackout.starts_at, blackout.ends_at, '[)') && tstzrange(target_start, target_end, '[)')
    )
    and exists (
      select 1
      from app.resource_availability_rules rule
      where rule.resource_id = target_resource
        and rule.is_active
        and rule.day_of_week = extract(dow from target_start at time zone coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta'))::integer
        and (target_start at time zone coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta'))::date
          = (target_end at time zone coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta'))::date
        and (target_start at time zone coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta'))::time >= rule.opens_at
        and (target_end at time zone coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta'))::time <= rule.closes_at
    )
    and not exists (
      select 1 from app.bookings booking
      where booking.resource_id = target_resource
        and booking.status in ('APPROVED', 'CHECKED_IN')
        and tstzrange(booking.starts_at, booking.ends_at, '[)') && tstzrange(target_start, target_end, '[)')
    )
$$;

revoke all on function app.booking_slot_available(uuid, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function app.booking_slot_available(uuid, timestamptz, timestamptz) to fixflow_runtime;

alter table app.bookable_resources enable row level security;
alter table app.resource_features enable row level security;
alter table app.bookable_resource_features enable row level security;
alter table app.resource_availability_rules enable row level security;
alter table app.resource_blackouts enable row level security;
alter table app.bookings enable row level security;
alter table app.booking_histories enable row level security;

create policy bookable_resources_read on app.bookable_resources for select to fixflow_runtime
  using (is_active or app.current_actor_role() = 'ADMIN');
create policy bookable_resources_admin_write on app.bookable_resources for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');
create policy resource_features_read on app.resource_features for select to fixflow_runtime
  using (is_active or app.current_actor_role() = 'ADMIN');
create policy resource_features_admin_write on app.resource_features for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');
create policy bookable_resource_features_read on app.bookable_resource_features for select to fixflow_runtime using (true);
create policy bookable_resource_features_admin_write on app.bookable_resource_features for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');
create policy availability_rules_read on app.resource_availability_rules for select to fixflow_runtime using (is_active or app.current_actor_role() = 'ADMIN');
create policy availability_rules_admin_write on app.resource_availability_rules for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');
create policy resource_blackouts_admin on app.resource_blackouts for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN' and created_by = app.current_actor_id());

create policy bookings_owner_or_admin_read on app.bookings for select to fixflow_runtime
  using (requester_id = app.current_actor_id() or app.current_actor_role() = 'ADMIN');
create policy bookings_reporter_create on app.bookings for insert to fixflow_runtime
  with check (app.current_actor_role() = 'REPORTER' and requester_id = app.current_actor_id() and status = 'PENDING_APPROVAL');
create policy bookings_owner_update on app.bookings for update to fixflow_runtime
  using (app.current_actor_role() = 'REPORTER' and requester_id = app.current_actor_id())
  with check (requester_id = app.current_actor_id());
create policy bookings_admin_update on app.bookings for update to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');
create policy booking_histories_owner_or_admin_read on app.booking_histories for select to fixflow_runtime
  using (exists (
    select 1 from app.bookings booking where booking.id = booking_id
  ));
create policy booking_histories_actor_create on app.booking_histories for insert to fixflow_runtime
  with check (changed_by = app.current_actor_id() and exists (
    select 1 from app.bookings booking where booking.id = booking_id
  ));

create policy notifications_booking_create on app.notifications for insert to fixflow_runtime
  with check (
    resource_type = 'BOOKING'
    and exists (
      select 1
      from app.bookings booking
      where booking.id = resource_id
        and (
          (
            app.current_actor_role() = 'REPORTER'
            and type = 'BOOKING_SUBMITTED'
            and booking.requester_id = app.current_actor_id()
            and exists (
              select 1 from app.users recipient
              join app.roles role on role.id = recipient.role_id
              where recipient.id = recipient_id and recipient.is_active and role.code = 'ADMIN'
            )
          )
          or (
            app.current_actor_role() = 'ADMIN'
            and type = 'BOOKING_DECISION'
            and recipient_id = booking.requester_id
          )
        )
    )
  );

grant select, insert, update on app.bookable_resources, app.resource_features,
  app.bookable_resource_features, app.resource_availability_rules, app.resource_blackouts to fixflow_runtime;
grant select, insert, update on app.bookings to fixflow_runtime;
grant select, insert on app.booking_histories to fixflow_runtime;

insert into app.resource_features (id, code, name) values
  ('83000000-0000-4000-8000-000000000001', 'PROYEKTOR', 'Proyektor'),
  ('83000000-0000-4000-8000-000000000002', 'PENDINGIN', 'Pendingin ruangan'),
  ('83000000-0000-4000-8000-000000000003', 'KOMPUTER', 'Komputer')
on conflict (id) do nothing;

insert into app.bookable_resources (id, room_id, code, name, resource_type, capacity) values
  ('84000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000004', 'BOOK-TULT-UMUM', 'Area Kolaborasi TULT', 'ROOM', 40),
  ('84000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000005', 'BOOK-GKU-UMUM', 'Ruang Kegiatan GKU', 'ROOM', 50)
on conflict (id) do nothing;

insert into app.bookable_resource_features (resource_id, feature_id) values
  ('84000000-0000-4000-8000-000000000001', '83000000-0000-4000-8000-000000000001'),
  ('84000000-0000-4000-8000-000000000001', '83000000-0000-4000-8000-000000000002'),
  ('84000000-0000-4000-8000-000000000002', '83000000-0000-4000-8000-000000000001')
on conflict do nothing;

insert into app.resource_availability_rules (resource_id, day_of_week, opens_at, closes_at)
select resource.id, day_number, time '07:00', time '21:00'
from app.bookable_resources resource
cross join generate_series(1, 6) day_number
on conflict (resource_id, day_of_week) do nothing;

commit;
