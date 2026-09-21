begin;

create extension if not exists pgcrypto with schema extensions;

create schema if not exists app;
revoke all on schema app from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'fixflow_runtime') then
    create role fixflow_runtime nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
  end if;
end
$$;

grant fixflow_runtime to postgres;
grant usage on schema app to fixflow_runtime;

create table app.roles (
  id smallint primary key,
  code varchar(24) not null unique,
  constraint roles_code_check check (code in ('REPORTER', 'COORDINATOR', 'TECHNICIAN', 'ADMIN'))
);

create table app.users (
  id uuid primary key references auth.users(id) on update restrict on delete restrict,
  role_id smallint not null references app.roles(id) on update restrict on delete restrict,
  display_name varchar(120) not null check (length(btrim(display_name)) between 2 and 120),
  email varchar(254) not null,
  is_active boolean not null default true,
  must_change_password boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create unique index users_email_lower_key on app.users (lower(email));
create index users_role_active_idx on app.users (role_id, is_active);

create function app.current_actor_id() returns uuid
language sql stable
set search_path = pg_catalog
as $$
  select nullif(current_setting('app.actor_id', true), '')::uuid
$$;

create function app.current_actor_role() returns text
language sql stable security definer
set search_path = pg_catalog, app
as $$
  select r.code from app.users u join app.roles r on r.id = u.role_id
  where u.id = app.current_actor_id() and u.is_active
$$;

create table app.buildings (
  id uuid primary key default extensions.gen_random_uuid(),
  code varchar(80) not null unique,
  name varchar(160) not null,
  is_active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint buildings_text_check check (length(btrim(code)) > 0 and length(btrim(name)) > 0)
);

create table app.rooms (
  id uuid primary key default extensions.gen_random_uuid(),
  building_id uuid not null references app.buildings(id) on update restrict on delete restrict,
  code varchar(80) not null,
  name varchar(160) not null,
  is_active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (building_id, code),
  constraint rooms_text_check check (length(btrim(code)) > 0 and length(btrim(name)) > 0)
);
create index rooms_building_active_idx on app.rooms (building_id, is_active);

create table app.facility_categories (
  id uuid primary key default extensions.gen_random_uuid(),
  code varchar(80) not null unique,
  name varchar(160) not null,
  is_active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint facility_categories_text_check check (length(btrim(code)) > 0 and length(btrim(name)) > 0)
);

create table app.facilities (
  id uuid primary key default extensions.gen_random_uuid(),
  room_id uuid not null references app.rooms(id) on update restrict on delete restrict,
  facility_category_id uuid not null references app.facility_categories(id) on update restrict on delete restrict,
  asset_code varchar(80) not null unique,
  name varchar(160) not null,
  is_active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint facilities_text_check check (length(btrim(asset_code)) > 0 and length(btrim(name)) > 0)
);
create index facilities_room_active_idx on app.facilities (room_id, is_active);

create table app.ticket_categories (
  id uuid primary key default extensions.gen_random_uuid(),
  code varchar(80) not null unique,
  name varchar(160) not null,
  is_active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint ticket_categories_text_check check (length(btrim(code)) > 0 and length(btrim(name)) > 0)
);

create table app.vendors (
  id uuid primary key default extensions.gen_random_uuid(),
  code varchar(80) not null unique,
  name varchar(160) not null,
  service_description text,
  contact_name varchar(120),
  phone varchar(40),
  email varchar(254),
  is_active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint vendors_text_check check (length(btrim(code)) > 0 and length(btrim(name)) > 0)
);

create table app.technicians (
  id uuid primary key default extensions.gen_random_uuid(),
  name varchar(120) not null check (length(btrim(name)) between 2 and 120),
  type varchar(12) not null,
  user_id uuid unique references app.users(id) on update restrict on delete restrict,
  vendor_id uuid references app.vendors(id) on update restrict on delete restrict,
  specialty varchar(160),
  is_active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint technicians_type_check check (type in ('INTERNAL', 'EXTERNAL')),
  constraint technicians_shape_check check (
    (type = 'INTERNAL' and user_id is not null and vendor_id is null)
    or (type = 'EXTERNAL' and user_id is null and vendor_id is not null)
  )
);
create index technicians_vendor_active_idx on app.technicians (vendor_id, is_active) where type = 'EXTERNAL';

create sequence app.ticket_number_sequence start with 1;

create table app.tickets (
  id uuid primary key default extensions.gen_random_uuid(),
  reporter_id uuid not null references app.users(id) on update restrict on delete restrict,
  room_id uuid not null references app.rooms(id) on update restrict on delete restrict,
  ticket_number varchar(40) not null unique default (
    'FF-' || to_char(current_date, 'YYYY') || '-' || lpad(nextval('app.ticket_number_sequence')::text, 6, '0')
  ),
  facility_id uuid references app.facilities(id) on update restrict on delete restrict,
  category_id uuid references app.ticket_categories(id) on update restrict on delete restrict,
  title varchar(160) not null check (length(btrim(title)) between 5 and 160),
  description text not null check (length(btrim(description)) between 10 and 5000),
  urgent_flag boolean not null default false,
  priority varchar(16),
  status varchar(24) not null default 'SUBMITTED',
  location_snapshot jsonb not null check (jsonb_typeof(location_snapshot) = 'object'),
  submitted_at timestamptz not null default clock_timestamp(),
  first_triaged_at timestamptz,
  first_started_at timestamptz,
  closed_at timestamptz,
  terminated_at timestamptz,
  related_ticket_id uuid references app.tickets(id) on update restrict on delete restrict,
  terminal_reason text,
  version integer not null default 1 check (version > 0),
  constraint tickets_status_check check (status in (
    'SUBMITTED', 'NEED_INFORMATION', 'TRIAGED', 'ASSIGNED', 'IN_PROGRESS',
    'WAITING', 'RESOLVED', 'CLOSED', 'REJECTED', 'CANCELLED'
  )),
  constraint tickets_priority_check check (priority is null or priority in ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  constraint tickets_triage_fields_check check (
    status in ('SUBMITTED', 'NEED_INFORMATION', 'REJECTED', 'CANCELLED')
    or (category_id is not null and priority is not null)
  ),
  constraint tickets_terminal_reason_check check (
    (status in ('REJECTED', 'CANCELLED') and length(btrim(terminal_reason)) > 0)
    or (status not in ('REJECTED', 'CANCELLED') and terminal_reason is null)
  ),
  constraint tickets_timestamps_check check (
    (status = 'CLOSED') = (closed_at is not null)
    and ((status in ('CLOSED', 'REJECTED', 'CANCELLED')) = (terminated_at is not null))
  ),
  constraint tickets_related_not_self_check check (related_ticket_id is null or related_ticket_id <> id)
);
create index tickets_reporter_submitted_idx on app.tickets (reporter_id, submitted_at desc);
create index tickets_queue_idx on app.tickets (status, priority, submitted_at);
create index tickets_room_idx on app.tickets (room_id, submitted_at desc);

create table app.ticket_assignments (
  id uuid primary key default extensions.gen_random_uuid(),
  ticket_id uuid not null references app.tickets(id) on update restrict on delete restrict,
  handler_type varchar(12) not null,
  internal_technician_id uuid references app.technicians(id) on update restrict on delete restrict,
  vendor_id uuid references app.vendors(id) on update restrict on delete restrict,
  external_technician_id uuid references app.technicians(id) on update restrict on delete restrict,
  assigned_by uuid not null references app.users(id) on update restrict on delete restrict,
  assigned_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz,
  status varchar(16) not null default 'ACTIVE',
  previous_assignment_id uuid references app.ticket_assignments(id) on update restrict on delete restrict,
  reason text,
  end_reason text,
  handler_snapshot jsonb not null check (jsonb_typeof(handler_snapshot) = 'object'),
  constraint ticket_assignments_handler_type_check check (handler_type in ('INTERNAL', 'EXTERNAL')),
  constraint ticket_assignments_status_check check (status in ('ACTIVE', 'REASSIGNED', 'COMPLETED', 'CANCELLED')),
  constraint ticket_assignments_shape_check check (
    (handler_type = 'INTERNAL' and internal_technician_id is not null and vendor_id is null and external_technician_id is null)
    or (handler_type = 'EXTERNAL' and internal_technician_id is null and vendor_id is not null)
  ),
  constraint ticket_assignments_period_check check (
    (status = 'ACTIVE' and ended_at is null and end_reason is null)
    or (status <> 'ACTIVE' and ended_at is not null and ended_at >= assigned_at and length(btrim(end_reason)) > 0)
  )
);
create unique index ticket_assignments_one_active_idx on app.ticket_assignments (ticket_id) where status = 'ACTIVE';
create index ticket_assignments_internal_idx on app.ticket_assignments (internal_technician_id, status, assigned_at desc);
create index ticket_assignments_vendor_idx on app.ticket_assignments (vendor_id, status, assigned_at desc);

create table app.work_logs (
  id uuid primary key default extensions.gen_random_uuid(),
  assignment_id uuid not null references app.ticket_assignments(id) on update restrict on delete restrict,
  recorded_by uuid not null references app.users(id) on update restrict on delete restrict,
  event_type varchar(32) not null,
  visibility varchar(12) not null,
  description text not null check (length(btrim(description)) between 2 and 5000),
  wait_reason_code varchar(24),
  occurred_at timestamptz not null,
  recorded_at timestamptz not null default clock_timestamp(),
  performer_snapshot jsonb not null check (jsonb_typeof(performer_snapshot) = 'object'),
  corrects_work_log_id uuid references app.work_logs(id) on update restrict on delete restrict,
  constraint work_logs_event_type_check check (event_type in ('INSPECTION', 'PROGRESS', 'ACTION', 'WAIT', 'RESUME', 'CORRECTION')),
  constraint work_logs_visibility_check check (visibility in ('PUBLIC', 'INTERNAL')),
  constraint work_logs_wait_shape_check check (
    (event_type = 'WAIT' and wait_reason_code in ('PART', 'ACCESS', 'VENDOR_SCHEDULE', 'OTHER'))
    or (event_type <> 'WAIT' and wait_reason_code is null)
  ),
  constraint work_logs_correction_shape_check check (
    (event_type = 'CORRECTION' and corrects_work_log_id is not null)
    or (event_type <> 'CORRECTION' and corrects_work_log_id is null)
  )
);
create index work_logs_assignment_time_idx on app.work_logs (assignment_id, occurred_at desc, recorded_at desc);

create table app.resolutions (
  id uuid primary key default extensions.gen_random_uuid(),
  ticket_id uuid not null references app.tickets(id) on update restrict on delete restrict,
  assignment_id uuid not null references app.ticket_assignments(id) on update restrict on delete restrict,
  recorded_by uuid not null references app.users(id) on update restrict on delete restrict,
  finding text,
  action_summary text not null check (length(btrim(action_summary)) between 2 and 5000),
  test_result text not null check (length(btrim(test_result)) between 2 and 5000),
  no_photo_reason text,
  occurred_at timestamptz not null,
  recorded_at timestamptz not null default clock_timestamp(),
  status varchar(12) not null default 'PENDING',
  performer_snapshot jsonb not null check (jsonb_typeof(performer_snapshot) = 'object'),
  constraint resolutions_status_check check (status in ('PENDING', 'ACCEPTED', 'RETURNED'))
);
create unique index resolutions_one_pending_idx on app.resolutions (ticket_id) where status = 'PENDING';
create index resolutions_ticket_time_idx on app.resolutions (ticket_id, recorded_at desc);

create table app.verifications (
  id uuid primary key default extensions.gen_random_uuid(),
  resolution_id uuid not null unique references app.resolutions(id) on update restrict on delete restrict,
  verified_by uuid not null references app.users(id) on update restrict on delete restrict,
  decision varchar(12) not null,
  notes text not null check (length(btrim(notes)) between 2 and 5000),
  verified_at timestamptz not null,
  recorded_at timestamptz not null default clock_timestamp(),
  constraint verifications_decision_check check (decision in ('ACCEPTED', 'RETURNED'))
);

create table app.ticket_comments (
  id uuid primary key default extensions.gen_random_uuid(),
  ticket_id uuid not null references app.tickets(id) on update restrict on delete restrict,
  author_id uuid not null references app.users(id) on update restrict on delete restrict,
  comment_type varchar(24) not null,
  visibility varchar(12) not null,
  body text not null check (length(btrim(body)) between 1 and 3000),
  created_at timestamptz not null default clock_timestamp(),
  constraint ticket_comments_type_check check (comment_type in ('GENERAL', 'INFO_REQUEST', 'INFO_REPLY')),
  constraint ticket_comments_visibility_check check (visibility in ('PUBLIC', 'INTERNAL'))
);
create index ticket_comments_ticket_time_idx on app.ticket_comments (ticket_id, created_at);

create table app.attachments (
  id uuid primary key default extensions.gen_random_uuid(),
  uploaded_by uuid not null references app.users(id) on update restrict on delete restrict,
  purpose varchar(16) not null,
  ticket_id uuid references app.tickets(id) on update restrict on delete restrict,
  work_log_id uuid references app.work_logs(id) on update restrict on delete restrict,
  resolution_id uuid references app.resolutions(id) on update restrict on delete restrict,
  bucket varchar(80) not null default 'ticket-attachments',
  storage_key text not null,
  mime_type varchar(80) not null,
  size_bytes bigint not null check (size_bytes between 1 and 2000000),
  reserved_bytes bigint not null check (reserved_bytes between 1 and 2000000),
  status varchar(16) not null default 'PENDING',
  visibility varchar(12) not null default 'PUBLIC',
  created_at timestamptz not null default clock_timestamp(),
  upload_expires_at timestamptz not null,
  validated_at timestamptz,
  linked_at timestamptz,
  failure_reason text,
  unique (bucket, storage_key),
  constraint attachments_purpose_check check (purpose in ('REPORT', 'WORK_LOG', 'RESOLUTION')),
  constraint attachments_mime_check check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  constraint attachments_status_check check (status in ('PENDING', 'VALIDATED', 'LINKED', 'REJECTED', 'EXPIRED')),
  constraint attachments_visibility_check check (visibility in ('PUBLIC', 'INTERNAL')),
  constraint attachments_lifecycle_check check (
    (status = 'PENDING' and validated_at is null and linked_at is null and failure_reason is null)
    or (status = 'VALIDATED' and validated_at is not null and linked_at is null and failure_reason is null)
    or (status = 'LINKED' and validated_at is not null and linked_at is not null and ticket_id is not null and failure_reason is null)
    or (status in ('REJECTED', 'EXPIRED') and linked_at is null and length(btrim(failure_reason)) > 0)
  ),
  constraint attachments_parent_shape_check check (
    (status <> 'LINKED' and ticket_id is null and work_log_id is null and resolution_id is null)
    or (status = 'LINKED' and purpose = 'REPORT' and ticket_id is not null and work_log_id is null and resolution_id is null)
    or (status = 'LINKED' and purpose = 'WORK_LOG' and ticket_id is not null and work_log_id is not null and resolution_id is null)
    or (status = 'LINKED' and purpose = 'RESOLUTION' and ticket_id is not null and work_log_id is null and resolution_id is not null)
  )
);
create index attachments_owner_status_idx on app.attachments (uploaded_by, status, created_at desc);
create index attachments_ticket_idx on app.attachments (ticket_id, created_at) where status = 'LINKED';
create index attachments_expiry_idx on app.attachments (status, upload_expires_at) where status = 'PENDING';

create table app.ticket_status_histories (
  id uuid primary key default extensions.gen_random_uuid(),
  ticket_id uuid not null references app.tickets(id) on update restrict on delete restrict,
  changed_by uuid not null references app.users(id) on update restrict on delete restrict,
  from_status varchar(24),
  to_status varchar(24) not null,
  reason text,
  request_id uuid not null,
  changed_at timestamptz not null default clock_timestamp(),
  constraint ticket_status_histories_from_check check (from_status is null or from_status in (
    'SUBMITTED', 'NEED_INFORMATION', 'TRIAGED', 'ASSIGNED', 'IN_PROGRESS',
    'WAITING', 'RESOLVED', 'CLOSED', 'REJECTED', 'CANCELLED'
  )),
  constraint ticket_status_histories_to_check check (to_status in (
    'SUBMITTED', 'NEED_INFORMATION', 'TRIAGED', 'ASSIGNED', 'IN_PROGRESS',
    'WAITING', 'RESOLVED', 'CLOSED', 'REJECTED', 'CANCELLED'
  ))
);
create index ticket_status_histories_ticket_time_idx on app.ticket_status_histories (ticket_id, changed_at, id);

create table app.activity_logs (
  id uuid primary key default extensions.gen_random_uuid(),
  actor_id uuid references app.users(id) on update restrict on delete restrict,
  ticket_id uuid references app.tickets(id) on update restrict on delete restrict,
  action varchar(64) not null,
  resource_type varchar(48) not null,
  resource_id text not null,
  safe_changes jsonb not null default '{}'::jsonb check (jsonb_typeof(safe_changes) = 'object'),
  request_id uuid not null,
  created_at timestamptz not null default clock_timestamp()
);
create index activity_logs_action_time_idx on app.activity_logs (action, created_at desc);
create index activity_logs_ticket_time_idx on app.activity_logs (ticket_id, created_at desc) where ticket_id is not null;

create table app.idempotency_keys (
  actor_id uuid not null references app.users(id) on update restrict on delete restrict,
  key uuid not null,
  operation varchar(120) not null,
  request_hash varchar(64) not null check (request_hash ~ '^[0-9a-f]{64}$'),
  response_status integer not null check (response_status between 200 and 599),
  response_data jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  primary key (actor_id, operation, key),
  constraint idempotency_expiry_check check (expires_at > created_at)
);
create index idempotency_expiry_idx on app.idempotency_keys (expires_at);

create table app.rate_limit_buckets (
  key_hash varchar(64) not null check (key_hash ~ '^[0-9a-f]{64}$'),
  action varchar(40) not null,
  window_start timestamptz not null,
  expires_at timestamptz not null,
  request_count integer not null default 1 check (request_count >= 0),
  primary key (key_hash, action, window_start),
  constraint rate_limit_expiry_check check (expires_at > window_start)
);
create index rate_limit_expiry_idx on app.rate_limit_buckets (expires_at);

create table app.service_settings (
  id smallint primary key default 1 check (id = 1),
  unit_name varchar(160) not null,
  timezone varchar(64) not null default 'Asia/Jakarta',
  emergency_contact text,
  storage_soft_limit_bytes bigint not null default 700000000 check (storage_soft_limit_bytes > 0),
  storage_hard_limit_bytes bigint not null default 800000000 check (storage_hard_limit_bytes > 0),
  ticket_upload_limit_bytes bigint not null default 12000000 check (ticket_upload_limit_bytes > 0),
  updated_by uuid not null references app.users(id) on update restrict on delete restrict,
  updated_at timestamptz not null default clock_timestamp(),
  constraint service_settings_limits_check check (
    storage_soft_limit_bytes < storage_hard_limit_bytes
    and ticket_upload_limit_bytes <= storage_soft_limit_bytes
  )
);

create function app.set_updated_at() returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end
$$;

create trigger users_set_updated_at before update on app.users for each row execute function app.set_updated_at();
create trigger buildings_set_updated_at before update on app.buildings for each row execute function app.set_updated_at();
create trigger rooms_set_updated_at before update on app.rooms for each row execute function app.set_updated_at();
create trigger facility_categories_set_updated_at before update on app.facility_categories for each row execute function app.set_updated_at();
create trigger facilities_set_updated_at before update on app.facilities for each row execute function app.set_updated_at();
create trigger ticket_categories_set_updated_at before update on app.ticket_categories for each row execute function app.set_updated_at();
create trigger vendors_set_updated_at before update on app.vendors for each row execute function app.set_updated_at();
create trigger technicians_set_updated_at before update on app.technicians for each row execute function app.set_updated_at();

create function app.reject_mutation() returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  raise exception using errcode = '23000', message = tg_table_name || ' is append-only';
end
$$;

create trigger work_logs_append_only before update or delete on app.work_logs for each row execute function app.reject_mutation();
create trigger verifications_append_only before update or delete on app.verifications for each row execute function app.reject_mutation();
create trigger ticket_comments_append_only before update or delete on app.ticket_comments for each row execute function app.reject_mutation();
create trigger ticket_status_histories_append_only before update or delete on app.ticket_status_histories for each row execute function app.reject_mutation();
create trigger activity_logs_append_only before update or delete on app.activity_logs for each row execute function app.reject_mutation();

create function app.validate_technician() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare role_code text;
begin
  if tg_op = 'UPDATE' and old.is_active and not new.is_active and exists (
    select 1 from app.ticket_assignments a
    where a.status = 'ACTIVE'
      and (a.internal_technician_id = new.id or a.external_technician_id = new.id)
  ) then
    raise exception using errcode = '23514', message = 'Technician with an active assignment cannot be deactivated';
  end if;

  if new.is_active and new.type = 'INTERNAL' then
    select r.code into role_code
      from app.users u join app.roles r on r.id = u.role_id
      where u.id = new.user_id and u.is_active;
    if role_code is distinct from 'TECHNICIAN' then
      raise exception using errcode = '23514', message = 'Internal technician must reference an active TECHNICIAN user';
    end if;
  elsif new.is_active and not exists (select 1 from app.vendors v where v.id = new.vendor_id and v.is_active) then
    raise exception using errcode = '23514', message = 'External technician must reference an active vendor';
  end if;
  return new;
end
$$;
create trigger technicians_validate before insert or update on app.technicians for each row execute function app.validate_technician();

create function app.protect_user_access() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare old_role text;
declare new_role text;
begin
  select code into old_role from app.roles where id = old.role_id;
  select code into new_role from app.roles where id = new.role_id;

  if old.role_id <> new.role_id and app.current_actor_id() = old.id then
    raise exception using errcode = '42501', message = 'Users cannot change their own role';
  end if;
  if old_role = 'ADMIN' and (new_role <> 'ADMIN' or not new.is_active) and (
    select count(*) from app.users u join app.roles r on r.id = u.role_id
    where r.code = 'ADMIN' and u.is_active
  ) <= 1 then
    raise exception using errcode = '23514', message = 'The last active administrator cannot be removed';
  end if;
  if old_role = 'TECHNICIAN' and (new_role <> 'TECHNICIAN' or not new.is_active) and exists (
    select 1 from app.technicians tech
    join app.ticket_assignments assignment on assignment.internal_technician_id = tech.id
    where tech.user_id = old.id and assignment.status = 'ACTIVE'
  ) then
    raise exception using errcode = '23514', message = 'Technician with an active assignment cannot lose access';
  end if;
  return new;
end
$$;
create trigger users_protect_access before update on app.users for each row execute function app.protect_user_access();

create function app.validate_ticket() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if new.facility_id is not null and not exists (
    select 1 from app.facilities f where f.id = new.facility_id and f.room_id = new.room_id
  ) then
    raise exception using errcode = '23514', message = 'Facility does not belong to ticket room';
  end if;
  if new.related_ticket_id is not null and not exists (
    select 1 from app.tickets t where t.id = new.related_ticket_id and t.reporter_id = new.reporter_id
  ) then
    raise exception using errcode = '23514', message = 'Related ticket must belong to the same reporter';
  end if;
  return new;
end
$$;
create trigger tickets_validate before insert or update on app.tickets for each row execute function app.validate_ticket();

create function app.enforce_ticket_transition() returns trigger
language plpgsql
set search_path = pg_catalog
as $$
declare valid boolean := false;
declare actor_role text;
begin
  if new.version <> old.version + 1 then
    raise exception using errcode = '40001', message = 'Ticket version must increment by exactly one';
  end if;

  if new.status = old.status then
    return new;
  end if;

  valid := case old.status
    when 'SUBMITTED' then new.status in ('NEED_INFORMATION', 'TRIAGED', 'REJECTED', 'CANCELLED')
    when 'NEED_INFORMATION' then new.status in ('SUBMITTED', 'CANCELLED')
    when 'TRIAGED' then new.status in ('ASSIGNED', 'CANCELLED')
    when 'ASSIGNED' then new.status in ('IN_PROGRESS', 'ASSIGNED', 'CANCELLED')
    when 'IN_PROGRESS' then new.status in ('WAITING', 'RESOLVED', 'ASSIGNED', 'CANCELLED')
    when 'WAITING' then new.status in ('IN_PROGRESS', 'ASSIGNED', 'CANCELLED')
    when 'RESOLVED' then new.status in ('CLOSED', 'IN_PROGRESS')
    else false
  end;

  if not valid then
    raise exception using errcode = '23514', message = 'Invalid ticket status transition';
  end if;

  actor_role := app.current_actor_role();
  if actor_role = 'REPORTER' and not (
    (old.status = 'NEED_INFORMATION' and new.status = 'SUBMITTED')
    or (old.status in ('SUBMITTED', 'NEED_INFORMATION') and new.status = 'CANCELLED')
  ) then
    raise exception using errcode = '42501', message = 'Reporter is not allowed to perform this transition';
  elsif actor_role = 'TECHNICIAN' and not (
    (old.status = 'ASSIGNED' and new.status = 'IN_PROGRESS')
    or (old.status = 'IN_PROGRESS' and new.status in ('WAITING', 'RESOLVED'))
    or (old.status = 'WAITING' and new.status = 'IN_PROGRESS')
  ) then
    raise exception using errcode = '42501', message = 'Technician is not allowed to perform this transition';
  elsif actor_role not in ('REPORTER', 'TECHNICIAN', 'COORDINATOR') then
    raise exception using errcode = '42501', message = 'Actor role cannot change ticket status';
  end if;
  return new;
end
$$;
create trigger tickets_enforce_transition before update on app.tickets for each row execute function app.enforce_ticket_transition();

create function app.validate_assignment() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare person_vendor uuid;
begin
  if new.handler_type = 'INTERNAL' and not exists (
    select 1 from app.technicians t where t.id = new.internal_technician_id and t.type = 'INTERNAL' and t.is_active
  ) then
    raise exception using errcode = '23514', message = 'Invalid active internal technician';
  end if;

  if new.handler_type = 'EXTERNAL' then
    if not exists (select 1 from app.vendors v where v.id = new.vendor_id and v.is_active) then
      raise exception using errcode = '23514', message = 'Invalid active vendor';
    end if;
    if new.external_technician_id is not null then
      select t.vendor_id into person_vendor from app.technicians t
        where t.id = new.external_technician_id and t.type = 'EXTERNAL' and t.is_active;
      if person_vendor is distinct from new.vendor_id then
        raise exception using errcode = '23514', message = 'External technician does not belong to assignment vendor';
      end if;
    end if;
  end if;

  if new.previous_assignment_id is not null and not exists (
    select 1 from app.ticket_assignments p
      where p.id = new.previous_assignment_id and p.ticket_id = new.ticket_id and p.assigned_at <= new.assigned_at
  ) then
    raise exception using errcode = '23514', message = 'Previous assignment must belong to the same ticket';
  end if;
  return new;
end
$$;
create trigger ticket_assignments_validate before insert or update on app.ticket_assignments for each row execute function app.validate_assignment();

create function app.protect_assignment_history() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if old.status <> 'ACTIVE' then
    raise exception using errcode = '23000', message = 'Ended assignment is immutable';
  end if;
  if new.ticket_id <> old.ticket_id
    or new.handler_type <> old.handler_type
    or new.internal_technician_id is distinct from old.internal_technician_id
    or new.vendor_id is distinct from old.vendor_id
    or new.assigned_by <> old.assigned_by
    or new.assigned_at <> old.assigned_at
    or new.previous_assignment_id is distinct from old.previous_assignment_id
    or new.handler_snapshot <> old.handler_snapshot
  then
    raise exception using errcode = '23000', message = 'Assignment identity is immutable';
  end if;
  if new.external_technician_id is distinct from old.external_technician_id
    and exists (select 1 from app.work_logs w where w.assignment_id = old.id)
  then
    raise exception using errcode = '23000', message = 'Personnel cannot change after work is recorded';
  end if;
  return new;
end
$$;
create trigger ticket_assignments_protect before update on app.ticket_assignments for each row execute function app.protect_assignment_history();

create function app.validate_work_log() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if not exists (select 1 from app.ticket_assignments a where a.id = new.assignment_id and a.status = 'ACTIVE') then
    raise exception using errcode = '23514', message = 'Work log requires an active assignment';
  end if;
  if new.corrects_work_log_id is not null and not exists (
    select 1 from app.work_logs w where w.id = new.corrects_work_log_id and w.assignment_id = new.assignment_id
  ) then
    raise exception using errcode = '23514', message = 'Correction must target a work log on the same assignment';
  end if;
  return new;
end
$$;
create trigger work_logs_validate before insert on app.work_logs for each row execute function app.validate_work_log();

create function app.validate_resolution() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if not exists (
    select 1 from app.ticket_assignments a
      where a.id = new.assignment_id and a.ticket_id = new.ticket_id and a.status = 'ACTIVE'
  ) then
    raise exception using errcode = '23514', message = 'Resolution assignment must be active and belong to ticket';
  end if;
  return new;
end
$$;
create trigger resolutions_validate before insert on app.resolutions for each row execute function app.validate_resolution();

create function app.protect_resolution() returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if old.status <> 'PENDING' or new.status not in ('ACCEPTED', 'RETURNED')
    or (to_jsonb(new) - 'status') <> (to_jsonb(old) - 'status')
  then
    raise exception using errcode = '23000', message = 'Resolution is append-only except for its verification status';
  end if;
  return new;
end
$$;
create trigger resolutions_protect before update on app.resolutions for each row execute function app.protect_resolution();
create trigger resolutions_no_delete before delete on app.resolutions for each row execute function app.reject_mutation();

create function app.validate_verification() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare resolution_status text;
declare verifier_role text;
begin
  select r.status into resolution_status from app.resolutions r where r.id = new.resolution_id for update;
  if resolution_status is distinct from 'PENDING' then
    raise exception using errcode = '23514', message = 'Only pending resolution can be verified';
  end if;
  select role.code into verifier_role
    from app.users u join app.roles role on role.id = u.role_id
    where u.id = new.verified_by and u.is_active;
  if verifier_role is distinct from 'COORDINATOR' then
    raise exception using errcode = '42501', message = 'Only an active coordinator can verify';
  end if;
  return new;
end
$$;
create trigger verifications_validate before insert on app.verifications for each row execute function app.validate_verification();

create function app.validate_attachment_parent() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare parent_ticket uuid;
begin
  if new.status <> 'LINKED' then return new; end if;
  if new.purpose = 'WORK_LOG' then
    select a.ticket_id into parent_ticket
      from app.work_logs w join app.ticket_assignments a on a.id = w.assignment_id
      where w.id = new.work_log_id;
  elsif new.purpose = 'RESOLUTION' then
    select r.ticket_id into parent_ticket from app.resolutions r where r.id = new.resolution_id;
  else
    parent_ticket := new.ticket_id;
  end if;
  if parent_ticket is distinct from new.ticket_id then
    raise exception using errcode = '23514', message = 'Attachment parent does not belong to ticket';
  end if;
  return new;
end
$$;
create trigger attachments_validate_parent before insert or update on app.attachments for each row execute function app.validate_attachment_parent();

create function app.validate_ticket_attachment_quota() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare total_bytes bigint;
declare limit_bytes bigint;
begin
  if new.status = 'LINKED' and (old.status is distinct from 'LINKED' or old.ticket_id is distinct from new.ticket_id) then
    select coalesce(sum(a.reserved_bytes), 0) into total_bytes
      from app.attachments a where a.ticket_id = new.ticket_id and a.status = 'LINKED';
    select ticket_upload_limit_bytes into limit_bytes from app.service_settings where id = 1;
    if limit_bytes is null or total_bytes > limit_bytes then
      raise exception using errcode = '23514', message = 'Ticket attachment quota exceeded or service settings missing';
    end if;
  end if;
  return new;
end
$$;
create trigger attachments_validate_quota after update on app.attachments for each row execute function app.validate_ticket_attachment_quota();

create function app.validate_resolution_evidence() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if new.no_photo_reason is null and not exists (
    select 1 from app.attachments a where a.resolution_id = new.id and a.status = 'LINKED'
  ) then
    raise exception using errcode = '23514', message = 'Resolution requires linked photo evidence or a no-photo reason';
  end if;
  return new;
end
$$;
create constraint trigger resolutions_validate_evidence
after insert or update on app.resolutions
deferrable initially deferred
for each row execute function app.validate_resolution_evidence();

create function app.validate_closed_ticket() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if new.status = 'CLOSED' and old.status <> 'CLOSED' then
    if exists (select 1 from app.ticket_assignments a where a.ticket_id = new.id and a.status = 'ACTIVE') then
      raise exception using errcode = '23514', message = 'Closed ticket cannot have an active assignment';
    end if;
    if not exists (
      select 1 from app.resolutions r join app.verifications v on v.resolution_id = r.id
      where r.ticket_id = new.id and r.status = 'ACCEPTED' and v.decision = 'ACCEPTED'
    ) then
      raise exception using errcode = '23514', message = 'Closed ticket requires an accepted verification';
    end if;
  end if;
  return new;
end
$$;
create trigger tickets_validate_closed before update on app.tickets for each row execute function app.validate_closed_ticket();

create function app.can_read_ticket(target_ticket uuid) returns boolean
language sql stable security definer
set search_path = pg_catalog, app
as $$
  select case app.current_actor_role()
    when 'COORDINATOR' then true
    when 'REPORTER' then exists (
      select 1 from app.tickets t where t.id = target_ticket and t.reporter_id = app.current_actor_id()
    )
    when 'TECHNICIAN' then exists (
      select 1 from app.ticket_assignments a
      join app.technicians tech on tech.id = a.internal_technician_id
      where a.ticket_id = target_ticket and tech.user_id = app.current_actor_id()
    )
    else false
  end
$$;

create function app.can_read_ticket_event(target_ticket uuid, event_time timestamptz, event_visibility text) returns boolean
language sql stable security definer
set search_path = pg_catalog, app
as $$
  select case app.current_actor_role()
    when 'COORDINATOR' then true
    when 'REPORTER' then event_visibility = 'PUBLIC' and exists (
      select 1 from app.tickets t where t.id = target_ticket and t.reporter_id = app.current_actor_id()
    )
    when 'TECHNICIAN' then exists (
      select 1 from app.ticket_assignments a
      join app.technicians tech on tech.id = a.internal_technician_id
      where a.ticket_id = target_ticket and tech.user_id = app.current_actor_id()
        and (a.status = 'ACTIVE' or event_time <= a.ended_at)
    )
    else false
  end
$$;

create function app.current_storage_reserved() returns bigint
language sql stable security definer
set search_path = pg_catalog, app
as $$
  select coalesce(sum(a.reserved_bytes), 0)::bigint
  from app.attachments a
  where a.status in ('PENDING', 'VALIDATED', 'LINKED')
$$;

create function app.display_name(target_user uuid) returns text
language sql stable security definer
set search_path = pg_catalog, app
as $$
  select u.display_name from app.users u where u.id = target_user and u.is_active
$$;

create function app.complete_password_change() returns void
language plpgsql security definer
set search_path = pg_catalog, app
as $$
begin
  if app.current_actor_id() is null then
    raise exception using errcode = '42501', message = 'Actor context is required';
  end if;
  update app.users set must_change_password = false where id = app.current_actor_id() and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active profile not found'; end if;
end
$$;

revoke all on function app.current_actor_id() from public;
revoke all on function app.current_actor_role() from public;
revoke all on function app.can_read_ticket(uuid) from public;
revoke all on function app.can_read_ticket_event(uuid, timestamptz, text) from public;
revoke all on function app.current_storage_reserved() from public;
revoke all on function app.display_name(uuid) from public;
revoke all on function app.complete_password_change() from public;
grant execute on function app.current_actor_id() to fixflow_runtime;
grant execute on function app.current_actor_role() to fixflow_runtime;
grant execute on function app.can_read_ticket(uuid) to fixflow_runtime;
grant execute on function app.can_read_ticket_event(uuid, timestamptz, text) to fixflow_runtime;
grant execute on function app.current_storage_reserved() to fixflow_runtime;
grant execute on function app.display_name(uuid) to fixflow_runtime;
grant execute on function app.complete_password_change() to fixflow_runtime;

alter table app.users enable row level security;
alter table app.tickets enable row level security;
alter table app.ticket_assignments enable row level security;
alter table app.work_logs enable row level security;
alter table app.resolutions enable row level security;
alter table app.verifications enable row level security;
alter table app.ticket_comments enable row level security;
alter table app.attachments enable row level security;
alter table app.ticket_status_histories enable row level security;
alter table app.activity_logs enable row level security;
alter table app.buildings enable row level security;
alter table app.rooms enable row level security;
alter table app.facility_categories enable row level security;
alter table app.facilities enable row level security;
alter table app.ticket_categories enable row level security;
alter table app.vendors enable row level security;
alter table app.technicians enable row level security;
alter table app.service_settings enable row level security;

create policy users_read_self_or_operations on app.users for select to fixflow_runtime
  using (id = app.current_actor_id() or app.current_actor_role() in ('COORDINATOR', 'ADMIN'));
create policy users_admin_write on app.users for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');

create policy tickets_read_authorized on app.tickets for select to fixflow_runtime using (
  app.current_actor_role() = 'COORDINATOR'
  or (app.current_actor_role() = 'REPORTER' and reporter_id = app.current_actor_id())
  or (app.current_actor_role() = 'TECHNICIAN' and app.can_read_ticket(id))
);
create policy tickets_reporter_create on app.tickets for insert to fixflow_runtime
  with check (app.current_actor_role() = 'REPORTER' and reporter_id = app.current_actor_id() and status = 'SUBMITTED');
create policy tickets_coordinator_update on app.tickets for update to fixflow_runtime
  using (app.current_actor_role() = 'COORDINATOR') with check (app.current_actor_role() = 'COORDINATOR');
create policy tickets_reporter_update on app.tickets for update to fixflow_runtime
  using (app.current_actor_role() = 'REPORTER' and reporter_id = app.current_actor_id() and status in ('SUBMITTED', 'NEED_INFORMATION'))
  with check (reporter_id = app.current_actor_id());
create policy tickets_technician_update on app.tickets for update to fixflow_runtime
  using (app.current_actor_role() = 'TECHNICIAN' and app.can_read_ticket(id))
  with check (app.current_actor_role() = 'TECHNICIAN' and app.can_read_ticket(id));

create policy assignments_read_authorized on app.ticket_assignments for select to fixflow_runtime
  using (app.can_read_ticket(ticket_id));
create policy assignments_coordinator_write on app.ticket_assignments for insert to fixflow_runtime
  with check (app.current_actor_role() = 'COORDINATOR' and assigned_by = app.current_actor_id());
create policy assignments_coordinator_update on app.ticket_assignments for update to fixflow_runtime
  using (app.current_actor_role() = 'COORDINATOR') with check (app.current_actor_role() = 'COORDINATOR');

create policy work_logs_read_authorized on app.work_logs for select to fixflow_runtime using (
  exists (
    select 1 from app.ticket_assignments a
    where a.id = assignment_id and app.can_read_ticket_event(a.ticket_id, recorded_at, visibility)
  )
);
create policy work_logs_operations_create on app.work_logs for insert to fixflow_runtime with check (
  recorded_by = app.current_actor_id() and app.current_actor_role() in ('COORDINATOR', 'TECHNICIAN')
);

create policy resolutions_read_authorized on app.resolutions for select to fixflow_runtime
  using (app.can_read_ticket_event(ticket_id, recorded_at, 'PUBLIC'));
create policy resolutions_operations_create on app.resolutions for insert to fixflow_runtime
  with check (recorded_by = app.current_actor_id() and app.current_actor_role() in ('COORDINATOR', 'TECHNICIAN'));
create policy resolutions_coordinator_update on app.resolutions for update to fixflow_runtime
  using (app.current_actor_role() = 'COORDINATOR') with check (app.current_actor_role() = 'COORDINATOR');

create policy verifications_read_authorized on app.verifications for select to fixflow_runtime using (
  exists (select 1 from app.resolutions r where r.id = resolution_id and app.can_read_ticket_event(r.ticket_id, recorded_at, 'PUBLIC'))
);
create policy verifications_coordinator_create on app.verifications for insert to fixflow_runtime
  with check (app.current_actor_role() = 'COORDINATOR' and verified_by = app.current_actor_id());

create policy comments_read_authorized on app.ticket_comments for select to fixflow_runtime
  using (app.can_read_ticket_event(ticket_id, created_at, visibility));
create policy comments_author_create on app.ticket_comments for insert to fixflow_runtime
  with check (author_id = app.current_actor_id() and app.can_read_ticket(ticket_id));

create policy attachments_read_authorized on app.attachments for select to fixflow_runtime using (
  uploaded_by = app.current_actor_id()
  or (ticket_id is not null and app.can_read_ticket_event(ticket_id, created_at, visibility))
);
create policy attachments_owner_create on app.attachments for insert to fixflow_runtime
  with check (uploaded_by = app.current_actor_id());
create policy attachments_owner_update on app.attachments for update to fixflow_runtime
  using (uploaded_by = app.current_actor_id()) with check (uploaded_by = app.current_actor_id());
create policy attachments_admin_cleanup_select on app.attachments for select to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN' and status in ('PENDING', 'REJECTED', 'EXPIRED'));
create policy attachments_admin_cleanup_update on app.attachments for update to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN' and status in ('PENDING', 'REJECTED', 'EXPIRED'))
  with check (app.current_actor_role() = 'ADMIN' and status in ('REJECTED', 'EXPIRED'));

create policy histories_read_authorized on app.ticket_status_histories for select to fixflow_runtime
  using (app.can_read_ticket_event(ticket_id, changed_at, 'PUBLIC'));
create policy histories_actor_create on app.ticket_status_histories for insert to fixflow_runtime
  with check (changed_by = app.current_actor_id() and app.can_read_ticket(ticket_id));

create policy activity_admin_read on app.activity_logs for select to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN');
create policy activity_actor_create on app.activity_logs for insert to fixflow_runtime
  with check (actor_id is null or actor_id = app.current_actor_id());

create policy buildings_read on app.buildings for select to fixflow_runtime using (is_active or app.current_actor_role() = 'ADMIN');
create policy rooms_read on app.rooms for select to fixflow_runtime using (is_active or app.current_actor_role() = 'ADMIN');
create policy facility_categories_read on app.facility_categories for select to fixflow_runtime using (is_active or app.current_actor_role() = 'ADMIN');
create policy facilities_read on app.facilities for select to fixflow_runtime using (is_active or app.current_actor_role() = 'ADMIN');
create policy ticket_categories_read on app.ticket_categories for select to fixflow_runtime using (is_active or app.current_actor_role() = 'ADMIN');
create policy vendors_read on app.vendors for select to fixflow_runtime
  using (app.current_actor_role() in ('COORDINATOR', 'ADMIN'));
create policy technicians_read on app.technicians for select to fixflow_runtime
  using (app.current_actor_role() in ('COORDINATOR', 'ADMIN', 'TECHNICIAN'));

create policy buildings_admin_write on app.buildings for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');
create policy rooms_admin_write on app.rooms for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');
create policy facility_categories_admin_write on app.facility_categories for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');
create policy facilities_admin_write on app.facilities for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');
create policy ticket_categories_admin_write on app.ticket_categories for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');
create policy vendors_admin_write on app.vendors for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');
create policy technicians_admin_write on app.technicians for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');
create policy service_settings_read on app.service_settings for select to fixflow_runtime using (true);
create policy service_settings_admin_update on app.service_settings for update to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN' and updated_by = app.current_actor_id());

grant select on app.roles, app.buildings, app.rooms, app.facility_categories, app.facilities,
  app.ticket_categories, app.vendors, app.technicians to fixflow_runtime;
grant select, insert, update on app.users, app.tickets, app.ticket_assignments, app.resolutions,
  app.attachments to fixflow_runtime;
grant select, insert on app.work_logs, app.verifications, app.ticket_comments,
  app.ticket_status_histories, app.activity_logs to fixflow_runtime;
grant select, insert, update, delete on app.idempotency_keys, app.rate_limit_buckets to fixflow_runtime;
grant select, update on app.service_settings to fixflow_runtime;
grant insert, update on app.buildings, app.rooms, app.facility_categories, app.facilities,
  app.ticket_categories, app.vendors, app.technicians to fixflow_runtime;
grant usage, select on sequence app.ticket_number_sequence to fixflow_runtime;

alter default privileges in schema app revoke all on tables from public, anon, authenticated;
alter default privileges in schema app revoke all on sequences from public, anon, authenticated;
alter default privileges in schema app revoke all on functions from public, anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ticket-attachments',
  'ticket-attachments',
  false,
  2000000,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

insert into app.roles (id, code) values
  (1, 'REPORTER'),
  (2, 'COORDINATOR'),
  (3, 'TECHNICIAN'),
  (4, 'ADMIN')
on conflict (id) do update set code = excluded.code;

commit;
