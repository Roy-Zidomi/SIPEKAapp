begin;

create table app.equipment_types (
  id uuid primary key default extensions.gen_random_uuid(),
  ticket_category_id uuid not null references app.ticket_categories(id) on update restrict on delete restrict,
  code varchar(80) not null unique,
  name varchar(160) not null,
  description text,
  max_loan_days integer not null default 7 check (max_loan_days between 1 and 90),
  is_active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint equipment_types_text_check check (
    length(btrim(code)) between 2 and 80 and length(btrim(name)) between 2 and 160
  )
);

create table app.equipment_assets (
  id uuid primary key default extensions.gen_random_uuid(),
  equipment_type_id uuid not null references app.equipment_types(id) on update restrict on delete restrict,
  home_room_id uuid not null references app.rooms(id) on update restrict on delete restrict,
  asset_code varchar(80) not null unique,
  name varchar(160) not null,
  condition varchar(16) not null default 'GOOD',
  status varchar(16) not null default 'AVAILABLE',
  is_active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint equipment_assets_condition_check check (condition in ('EXCELLENT', 'GOOD', 'FAIR', 'DAMAGED')),
  constraint equipment_assets_status_check check (status in ('AVAILABLE', 'RESERVED', 'ON_LOAN', 'MAINTENANCE', 'RETIRED')),
  constraint equipment_assets_text_check check (
    length(btrim(asset_code)) between 2 and 80 and length(btrim(name)) between 2 and 160
  ),
  constraint equipment_assets_active_status_check check (is_active or status in ('MAINTENANCE', 'RETIRED'))
);
create index equipment_assets_type_status_idx on app.equipment_assets (equipment_type_id, status, is_active);

create table app.loan_requests (
  id uuid primary key default extensions.gen_random_uuid(),
  requester_id uuid not null references app.users(id) on update restrict on delete restrict,
  purpose varchar(500) not null check (length(btrim(purpose)) between 5 and 500),
  needed_from timestamptz not null,
  due_at timestamptz not null,
  status varchar(28) not null default 'PENDING_APPROVAL',
  decision_reason text,
  decided_by uuid references app.users(id) on update restrict on delete restrict,
  decided_at timestamptz,
  checked_out_by uuid references app.users(id) on update restrict on delete restrict,
  checked_out_at timestamptz,
  returned_by uuid references app.users(id) on update restrict on delete restrict,
  returned_at timestamptz,
  cancelled_by uuid references app.users(id) on update restrict on delete restrict,
  cancellation_reason text,
  cancelled_at timestamptz,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint loan_requests_period_check check (due_at > needed_from),
  constraint loan_requests_status_check check (status in (
    'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'ON_LOAN', 'RETURNED', 'RETURNED_WITH_ISSUE'
  )),
  constraint loan_requests_decision_shape_check check (
    (status = 'REJECTED' and decided_by is not null and decided_at is not null and length(btrim(decision_reason)) >= 3)
    or (status in ('APPROVED', 'ON_LOAN', 'RETURNED', 'RETURNED_WITH_ISSUE') and decided_by is not null and decided_at is not null)
    or status in ('PENDING_APPROVAL', 'CANCELLED')
  ),
  constraint loan_requests_checkout_shape_check check (
    (status in ('ON_LOAN', 'RETURNED', 'RETURNED_WITH_ISSUE') and checked_out_by is not null and checked_out_at is not null)
    or (status not in ('ON_LOAN', 'RETURNED', 'RETURNED_WITH_ISSUE') and checked_out_by is null and checked_out_at is null)
  ),
  constraint loan_requests_return_shape_check check (
    (status in ('RETURNED', 'RETURNED_WITH_ISSUE') and returned_by is not null and returned_at is not null)
    or (status not in ('RETURNED', 'RETURNED_WITH_ISSUE') and returned_by is null and returned_at is null)
  ),
  constraint loan_requests_cancel_shape_check check (
    (status = 'CANCELLED' and cancelled_by is not null and cancelled_at is not null and length(btrim(cancellation_reason)) >= 3)
    or (status <> 'CANCELLED' and cancelled_by is null and cancelled_at is null and cancellation_reason is null)
  )
);
create index loan_requests_requester_time_idx on app.loan_requests (requester_id, created_at desc);
create index loan_requests_admin_queue_idx on app.loan_requests (status, needed_from, created_at);

create table app.loan_request_items (
  id uuid primary key default extensions.gen_random_uuid(),
  loan_request_id uuid not null references app.loan_requests(id) on update restrict on delete restrict,
  equipment_type_id uuid not null references app.equipment_types(id) on update restrict on delete restrict,
  quantity integer not null check (quantity between 1 and 50),
  created_at timestamptz not null default clock_timestamp(),
  unique (loan_request_id, equipment_type_id)
);

create table app.loan_allocations (
  id uuid primary key default extensions.gen_random_uuid(),
  loan_request_id uuid not null references app.loan_requests(id) on update restrict on delete restrict,
  asset_id uuid not null references app.equipment_assets(id) on update restrict on delete restrict,
  allocated_by uuid not null references app.users(id) on update restrict on delete restrict,
  allocation_start timestamptz not null,
  allocation_end timestamptz not null,
  status varchar(16) not null default 'ACTIVE',
  checkout_condition varchar(16),
  return_condition varchar(16),
  return_notes text,
  allocated_at timestamptz not null default clock_timestamp(),
  returned_at timestamptz,
  unique (loan_request_id, asset_id),
  constraint loan_allocations_status_check check (status in ('ACTIVE', 'RETURNED', 'CANCELLED')),
  constraint loan_allocations_period_check check (allocation_end > allocation_start),
  constraint loan_allocations_condition_check check (
    (checkout_condition is null or checkout_condition in ('EXCELLENT', 'GOOD', 'FAIR', 'DAMAGED'))
    and (return_condition is null or return_condition in ('EXCELLENT', 'GOOD', 'FAIR', 'DAMAGED'))
  ),
  constraint loan_allocations_return_shape_check check (
    (status = 'RETURNED' and returned_at is not null and return_condition is not null)
    or (status <> 'RETURNED' and returned_at is null and return_condition is null and return_notes is null)
  )
);
alter table app.loan_allocations add constraint loan_allocations_no_active_overlap
  exclude using gist (
    asset_id with =,
    tstzrange(allocation_start, allocation_end, '[)') with &&
  ) where (status = 'ACTIVE');
create index loan_allocations_request_idx on app.loan_allocations (loan_request_id, status);

create table app.loan_events (
  id uuid primary key default extensions.gen_random_uuid(),
  loan_request_id uuid not null references app.loan_requests(id) on update restrict on delete restrict,
  actor_id uuid not null references app.users(id) on update restrict on delete restrict,
  event_type varchar(24) not null,
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  request_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  constraint loan_events_type_check check (event_type in ('SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'CHECKED_OUT', 'RETURNED'))
);
create index loan_events_request_time_idx on app.loan_events (loan_request_id, created_at, id);

create table app.loan_issue_tickets (
  loan_event_id uuid primary key references app.loan_events(id) on update restrict on delete restrict,
  ticket_id uuid not null unique references app.tickets(id) on update restrict on delete restrict,
  created_at timestamptz not null default clock_timestamp()
);

create trigger equipment_types_set_updated_at before update on app.equipment_types
  for each row execute function app.set_updated_at();
create trigger equipment_assets_set_updated_at before update on app.equipment_assets
  for each row execute function app.set_updated_at();
create trigger loan_requests_set_updated_at before update on app.loan_requests
  for each row execute function app.set_updated_at();
create trigger loan_request_items_append_only before update or delete on app.loan_request_items
  for each row execute function app.reject_mutation();
create trigger loan_events_append_only before update or delete on app.loan_events
  for each row execute function app.reject_mutation();
create trigger loan_issue_tickets_append_only before update or delete on app.loan_issue_tickets
  for each row execute function app.reject_mutation();

create function app.validate_equipment_type() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if not exists (
    select 1 from app.ticket_categories category
    join app.service_domains domain on domain.id = category.service_domain_id
    where category.id = new.ticket_category_id and category.is_active and domain.code = 'FACILITY'
  ) then
    raise exception using errcode = '23514', message = 'Equipment type requires an active facility ticket category';
  end if;
  return new;
end
$$;
create trigger equipment_types_validate before insert or update on app.equipment_types
  for each row execute function app.validate_equipment_type();

create function app.equipment_type_available_count(p_equipment_type_id uuid) returns integer
language sql
stable
security definer
set search_path = pg_catalog, app
as $$
  select count(*)::integer
  from app.equipment_assets asset
  where asset.equipment_type_id = p_equipment_type_id
    and asset.is_active
    and asset.status = 'AVAILABLE'
$$;

create function app.enforce_loan_transition() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare
  actor_role text;
  valid boolean := false;
begin
  if new.version <> old.version + 1 then
    raise exception using errcode = '40001', message = 'Loan version must increment by exactly one';
  end if;
  if new.requester_id is distinct from old.requester_id
    or new.purpose is distinct from old.purpose
    or new.needed_from is distinct from old.needed_from
    or new.due_at is distinct from old.due_at then
    raise exception using errcode = '23000', message = 'Loan request identity is immutable';
  end if;
  if new.status = old.status then
    raise exception using errcode = '23000', message = 'Loan update requires a status transition';
  end if;
  valid := case old.status
    when 'PENDING_APPROVAL' then new.status in ('APPROVED', 'REJECTED', 'CANCELLED')
    when 'APPROVED' then new.status in ('ON_LOAN', 'CANCELLED')
    when 'ON_LOAN' then new.status in ('RETURNED', 'RETURNED_WITH_ISSUE')
    else false
  end;
  if not valid then
    raise exception using errcode = '23514', message = 'Invalid loan status transition';
  end if;
  actor_role := app.current_actor_role();
  if actor_role = 'REPORTER' and not (
    new.requester_id = app.current_actor_id() and new.status = 'CANCELLED'
  ) then
    raise exception using errcode = '42501', message = 'Reporter cannot perform loan transition';
  elsif actor_role = 'ADMIN' and new.status not in ('APPROVED', 'REJECTED', 'CANCELLED', 'ON_LOAN', 'RETURNED', 'RETURNED_WITH_ISSUE') then
    raise exception using errcode = '42501', message = 'Admin cannot perform loan transition';
  elsif actor_role not in ('REPORTER', 'ADMIN') then
    raise exception using errcode = '42501', message = 'Actor role cannot change loan status';
  end if;
  return new;
end
$$;
create trigger loan_requests_enforce_transition before update on app.loan_requests
  for each row execute function app.enforce_loan_transition();

create function app.protect_loan_allocation() returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if old.status <> 'ACTIVE' then
    raise exception using errcode = '23000', message = 'Ended loan allocation is immutable';
  end if;
  if new.loan_request_id is distinct from old.loan_request_id
    or new.asset_id is distinct from old.asset_id
    or new.allocated_by is distinct from old.allocated_by
    or new.allocation_start is distinct from old.allocation_start
    or new.allocation_end is distinct from old.allocation_end
    or new.allocated_at is distinct from old.allocated_at then
    raise exception using errcode = '23000', message = 'Loan allocation identity is immutable';
  end if;
  return new;
end
$$;
create trigger loan_allocations_protect before update on app.loan_allocations
  for each row execute function app.protect_loan_allocation();

alter table app.equipment_types enable row level security;
alter table app.equipment_assets enable row level security;
alter table app.loan_requests enable row level security;
alter table app.loan_request_items enable row level security;
alter table app.loan_allocations enable row level security;
alter table app.loan_events enable row level security;
alter table app.loan_issue_tickets enable row level security;

create policy equipment_types_read on app.equipment_types for select to fixflow_runtime
  using (is_active or app.current_actor_role() = 'ADMIN');
create policy equipment_types_admin_write on app.equipment_types for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');
create policy equipment_assets_admin_read on app.equipment_assets for select to fixflow_runtime
  using (
    app.current_actor_role() = 'ADMIN'
    or exists (
      select 1 from app.loan_allocations allocation
      join app.loan_requests loan on loan.id = allocation.loan_request_id
      where allocation.asset_id = equipment_assets.id and loan.requester_id = app.current_actor_id()
    )
  );
create policy equipment_assets_admin_write on app.equipment_assets for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');

create policy loans_owner_or_admin_read on app.loan_requests for select to fixflow_runtime
  using (requester_id = app.current_actor_id() or app.current_actor_role() = 'ADMIN');
create policy loans_reporter_create on app.loan_requests for insert to fixflow_runtime
  with check (app.current_actor_role() = 'REPORTER' and requester_id = app.current_actor_id() and status = 'PENDING_APPROVAL');
create policy loans_owner_update on app.loan_requests for update to fixflow_runtime
  using (app.current_actor_role() = 'REPORTER' and requester_id = app.current_actor_id())
  with check (requester_id = app.current_actor_id());
create policy loans_admin_update on app.loan_requests for update to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');

create policy loan_items_owner_or_admin_read on app.loan_request_items for select to fixflow_runtime
  using (exists (select 1 from app.loan_requests loan where loan.id = loan_request_id));
create policy loan_items_owner_create on app.loan_request_items for insert to fixflow_runtime
  with check (exists (
    select 1 from app.loan_requests loan
    where loan.id = loan_request_id and loan.requester_id = app.current_actor_id() and loan.status = 'PENDING_APPROVAL'
  ));
create policy loan_allocations_owner_or_admin_read on app.loan_allocations for select to fixflow_runtime
  using (exists (select 1 from app.loan_requests loan where loan.id = loan_request_id));
create policy loan_allocations_admin_write on app.loan_allocations for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN') with check (app.current_actor_role() = 'ADMIN');
create policy loan_events_owner_or_admin_read on app.loan_events for select to fixflow_runtime
  using (exists (select 1 from app.loan_requests loan where loan.id = loan_request_id));
create policy loan_events_actor_create on app.loan_events for insert to fixflow_runtime
  with check (actor_id = app.current_actor_id() and exists (
    select 1 from app.loan_requests loan where loan.id = loan_request_id
  ));
create policy loan_issues_owner_or_admin_read on app.loan_issue_tickets for select to fixflow_runtime
  using (exists (
    select 1 from app.loan_events event_row
    join app.loan_requests loan on loan.id = event_row.loan_request_id
    where event_row.id = loan_event_id
  ));
create policy loan_issues_admin_create on app.loan_issue_tickets for insert to fixflow_runtime
  with check (app.current_actor_role() = 'ADMIN');

create policy tickets_loan_create on app.tickets for insert to fixflow_runtime
  with check (
    app.current_actor_role() = 'ADMIN'
    and origin_type = 'LOAN'
    and status = 'SUBMITTED'
  );
create policy histories_admin_loan_create on app.ticket_status_histories for insert to fixflow_runtime
  with check (
    app.current_actor_role() = 'ADMIN'
    and changed_by = app.current_actor_id()
    and exists (select 1 from app.tickets ticket where ticket.id = ticket_id and ticket.origin_type = 'LOAN')
  );

create policy notifications_loan_create on app.notifications for insert to fixflow_runtime
  with check (
    resource_type = 'LOAN'
    and exists (
      select 1
      from app.loan_requests loan
      where loan.id = resource_id
        and (
          (
            app.current_actor_role() = 'REPORTER'
            and type = 'LOAN_SUBMITTED'
            and loan.requester_id = app.current_actor_id()
            and exists (
              select 1 from app.users recipient
              join app.roles role on role.id = recipient.role_id
              where recipient.id = recipient_id and recipient.is_active and role.code = 'ADMIN'
            )
          )
          or (
            app.current_actor_role() = 'ADMIN'
            and type = 'LOAN_UPDATE'
            and recipient_id = loan.requester_id
          )
        )
    )
  );

grant select, insert, update on app.equipment_types, app.equipment_assets to fixflow_runtime;
grant select, insert, update on app.loan_requests, app.loan_allocations to fixflow_runtime;
grant select, insert on app.loan_request_items, app.loan_events, app.loan_issue_tickets to fixflow_runtime;
grant execute on function app.equipment_type_available_count(uuid) to fixflow_runtime;

insert into app.equipment_types (id, ticket_category_id, code, name, description, max_loan_days) values
  ('85000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', 'PROYEKTOR_PORTABEL', 'Proyektor Portabel', 'Perangkat presentasi untuk kegiatan pembelajaran.', 3),
  ('85000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000002', 'LAPTOP', 'Laptop Pembelajaran', 'Laptop untuk kegiatan akademik dan laboratorium.', 7)
on conflict (id) do nothing;

insert into app.equipment_assets
  (id, equipment_type_id, home_room_id, asset_code, name, condition, status)
values
  ('86000000-0000-4000-8000-000000000001', '85000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000004', 'PRJ-TULT-001', 'Proyektor Portabel TULT 01', 'GOOD', 'AVAILABLE'),
  ('86000000-0000-4000-8000-000000000002', '85000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000005', 'PRJ-GKU-001', 'Proyektor Portabel GKU 01', 'GOOD', 'AVAILABLE'),
  ('86000000-0000-4000-8000-000000000003', '85000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000004', 'LTP-TULT-001', 'Laptop Pembelajaran TULT 01', 'EXCELLENT', 'AVAILABLE'),
  ('86000000-0000-4000-8000-000000000004', '85000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000005', 'LTP-GKU-001', 'Laptop Pembelajaran GKU 01', 'GOOD', 'AVAILABLE')
on conflict (id) do nothing;

commit;
