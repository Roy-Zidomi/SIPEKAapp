begin;

create table app.readiness_templates (
  id uuid primary key default extensions.gen_random_uuid(),
  code varchar(80) not null,
  name varchar(160) not null,
  version integer not null default 1 check (version > 0),
  valid_for_minutes integer not null default 480 check (valid_for_minutes between 30 and 10080),
  is_active boolean not null default true,
  created_by uuid references app.users(id) on update restrict on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (code, version),
  constraint readiness_templates_text_check check (
    length(btrim(code)) between 2 and 80 and length(btrim(name)) between 2 and 160
  )
);

create table app.readiness_template_items (
  id uuid primary key default extensions.gen_random_uuid(),
  template_id uuid not null references app.readiness_templates(id) on update restrict on delete restrict,
  ticket_category_id uuid not null references app.ticket_categories(id) on update restrict on delete restrict,
  code varchar(80) not null,
  label varchar(160) not null,
  description text,
  is_required boolean not null default true,
  is_critical boolean not null default false,
  sort_order integer not null check (sort_order between 1 and 1000),
  created_at timestamptz not null default clock_timestamp(),
  unique (template_id, code),
  unique (template_id, sort_order),
  constraint readiness_template_items_text_check check (
    length(btrim(code)) between 2 and 80 and length(btrim(label)) between 2 and 160
  )
);

create table app.room_readiness_templates (
  room_id uuid not null references app.rooms(id) on update restrict on delete restrict,
  template_id uuid not null references app.readiness_templates(id) on update restrict on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  primary key (room_id, template_id)
);

create table app.room_readiness_checks (
  id uuid primary key default extensions.gen_random_uuid(),
  room_id uuid not null references app.rooms(id) on update restrict on delete restrict,
  template_id uuid not null references app.readiness_templates(id) on update restrict on delete restrict,
  checked_by uuid not null references app.users(id) on update restrict on delete restrict,
  status varchar(16) not null,
  summary_notes text,
  checked_at timestamptz not null default clock_timestamp(),
  valid_until timestamptz not null,
  request_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  constraint room_readiness_checks_status_check check (status in ('READY', 'LIMITED', 'NOT_READY')),
  constraint room_readiness_checks_validity_check check (valid_until > checked_at),
  constraint room_readiness_checks_notes_check check (summary_notes is null or length(btrim(summary_notes)) between 2 and 3000)
);
create index room_readiness_checks_room_time_idx
  on app.room_readiness_checks (room_id, checked_at desc, id desc);

create table app.room_readiness_results (
  id uuid primary key default extensions.gen_random_uuid(),
  check_id uuid not null references app.room_readiness_checks(id) on update restrict on delete restrict,
  template_item_id uuid not null references app.readiness_template_items(id) on update restrict on delete restrict,
  result varchar(16) not null,
  notes text,
  item_code_snapshot varchar(80) not null,
  label_snapshot varchar(160) not null,
  is_required_snapshot boolean not null,
  is_critical_snapshot boolean not null,
  sort_order_snapshot integer not null,
  created_at timestamptz not null default clock_timestamp(),
  unique (check_id, template_item_id),
  constraint room_readiness_results_value_check check (result in ('PASS', 'FAIL', 'NOT_APPLICABLE')),
  constraint room_readiness_results_notes_check check (notes is null or length(btrim(notes)) between 2 and 3000)
);
create index room_readiness_results_check_order_idx
  on app.room_readiness_results (check_id, sort_order_snapshot);

create table app.readiness_issue_tickets (
  readiness_result_id uuid primary key references app.room_readiness_results(id) on update restrict on delete restrict,
  ticket_id uuid not null unique references app.tickets(id) on update restrict on delete restrict,
  created_at timestamptz not null default clock_timestamp()
);

create trigger readiness_templates_set_updated_at
  before update on app.readiness_templates
  for each row execute function app.set_updated_at();

create function app.protect_used_readiness_template() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if exists (select 1 from app.room_readiness_checks check_row where check_row.template_id = old.id)
    and (
      new.code is distinct from old.code
      or new.name is distinct from old.name
      or new.version is distinct from old.version
      or new.valid_for_minutes is distinct from old.valid_for_minutes
    ) then
    raise exception using errcode = '23000', message = 'Used readiness template is immutable';
  end if;
  return new;
end
$$;
create trigger readiness_templates_protect_used
  before update on app.readiness_templates
  for each row execute function app.protect_used_readiness_template();

create function app.protect_used_readiness_item() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if exists (
    select 1 from app.room_readiness_results result_row
    where result_row.template_item_id = old.id
  ) then
    raise exception using errcode = '23000', message = 'Used readiness item is immutable';
  end if;
  return coalesce(new, old);
end
$$;
create trigger readiness_items_protect_used
  before update or delete on app.readiness_template_items
  for each row execute function app.protect_used_readiness_item();

create trigger readiness_checks_append_only
  before update or delete on app.room_readiness_checks
  for each row execute function app.reject_mutation();
create trigger readiness_results_append_only
  before update or delete on app.room_readiness_results
  for each row execute function app.reject_mutation();
create trigger readiness_issue_links_append_only
  before update or delete on app.readiness_issue_tickets
  for each row execute function app.reject_mutation();

create function app.validate_readiness_check() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare
  required_count integer;
  answered_required_count integer;
  total_item_count integer;
  result_count integer;
  derived_status text;
begin
  if not exists (
    select 1 from app.room_readiness_templates mapping
    join app.readiness_templates template on template.id = mapping.template_id
    where mapping.room_id = new.room_id
      and mapping.template_id = new.template_id
      and template.is_active
  ) then
    raise exception using errcode = '23514', message = 'Readiness template is not active for room';
  end if;

  select count(*), count(*) filter (where item.is_required)
    into total_item_count, required_count
  from app.readiness_template_items item
  where item.template_id = new.template_id;

  select count(*), count(*) filter (
      where result_row.is_required_snapshot and result_row.result <> 'NOT_APPLICABLE'
    )
    into result_count, answered_required_count
  from app.room_readiness_results result_row
  where result_row.check_id = new.id;

  if total_item_count = 0 or result_count <> total_item_count or answered_required_count <> required_count then
    raise exception using errcode = '23514', message = 'Readiness check requires every template item';
  end if;

  if exists (
    select 1 from app.room_readiness_results result_row
    where result_row.check_id = new.id and result_row.result = 'FAIL' and result_row.is_critical_snapshot
  ) then
    derived_status := 'NOT_READY';
  elsif exists (
    select 1 from app.room_readiness_results result_row
    where result_row.check_id = new.id and result_row.result = 'FAIL'
  ) then
    derived_status := 'LIMITED';
  else
    derived_status := 'READY';
  end if;

  if new.status is distinct from derived_status then
    raise exception using errcode = '23514', message = 'Readiness status does not match results';
  end if;

  if exists (
    select 1
    from app.room_readiness_results result_row
    where result_row.check_id = new.id
      and result_row.result = 'FAIL'
      and result_row.is_critical_snapshot
      and not exists (
        select 1 from app.readiness_issue_tickets issue
        where issue.readiness_result_id = result_row.id
      )
  ) then
    raise exception using errcode = '23514', message = 'Critical readiness failure requires a linked ticket';
  end if;

  return new;
end
$$;
create constraint trigger readiness_checks_validate_complete
  after insert on app.room_readiness_checks
  deferrable initially deferred
  for each row execute function app.validate_readiness_check();

create or replace function app.can_read_ticket(target_ticket uuid) returns boolean
language sql stable security definer
set search_path = pg_catalog, app
as $$
  select case app.current_actor_role()
    when 'COORDINATOR' then true
    when 'REPORTER' then exists (
      select 1 from app.tickets ticket
      where ticket.id = target_ticket and ticket.reporter_id = app.current_actor_id()
    )
    when 'TECHNICIAN' then exists (
      select 1 from app.ticket_assignments assignment
      join app.technicians technician on technician.id = assignment.internal_technician_id
      where assignment.ticket_id = target_ticket and technician.user_id = app.current_actor_id()
    ) or exists (
      select 1 from app.tickets ticket
      where ticket.id = target_ticket
        and ticket.reporter_id = app.current_actor_id()
        and ticket.origin_type in ('READINESS', 'LOAN')
    )
    else false
  end
$$;

create function app.readiness_room_summaries(target_building uuid default null)
returns table (
  room_id uuid,
  room_code varchar,
  room_name varchar,
  building_id uuid,
  building_code varchar,
  building_name varchar,
  status text,
  checked_at timestamptz,
  valid_until timestamptz,
  check_id uuid
)
language sql stable security definer
set search_path = pg_catalog, app
as $$
  select room.id, room.code, room.name, building.id, building.code, building.name,
    case when latest.valid_until > clock_timestamp() then latest.status else 'NOT_CHECKED' end,
    latest.checked_at, latest.valid_until,
    case when latest.valid_until > clock_timestamp() then latest.id else null end
  from app.rooms room
  join app.buildings building on building.id = room.building_id
  left join lateral (
    select check_row.id, check_row.status, check_row.checked_at, check_row.valid_until
    from app.room_readiness_checks check_row
    where check_row.room_id = room.id
    order by check_row.checked_at desc, check_row.id desc
    limit 1
  ) latest on true
  where room.is_active and building.is_active
    and (target_building is null or building.id = target_building)
  order by building.name, room.name
$$;

revoke all on function app.readiness_room_summaries(uuid) from public, anon, authenticated;
grant execute on function app.readiness_room_summaries(uuid) to fixflow_runtime;

alter table app.readiness_templates enable row level security;
alter table app.readiness_template_items enable row level security;
alter table app.room_readiness_templates enable row level security;
alter table app.room_readiness_checks enable row level security;
alter table app.room_readiness_results enable row level security;
alter table app.readiness_issue_tickets enable row level security;

create policy readiness_templates_read on app.readiness_templates for select to fixflow_runtime
  using (is_active or app.current_actor_role() = 'ADMIN');
create policy readiness_templates_admin_write on app.readiness_templates for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN')
  with check (app.current_actor_role() = 'ADMIN');
create policy readiness_items_read on app.readiness_template_items for select to fixflow_runtime
  using (
    app.current_actor_role() in ('COORDINATOR', 'TECHNICIAN', 'ADMIN')
    and exists (
      select 1 from app.readiness_templates template
      where template.id = template_id and (template.is_active or app.current_actor_role() = 'ADMIN')
    )
  );
create policy readiness_items_admin_write on app.readiness_template_items for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN')
  with check (app.current_actor_role() = 'ADMIN');
create policy room_readiness_templates_read on app.room_readiness_templates for select to fixflow_runtime
  using (true);
create policy room_readiness_templates_admin_write on app.room_readiness_templates for all to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN')
  with check (app.current_actor_role() = 'ADMIN');

create policy readiness_checks_operations_read on app.room_readiness_checks for select to fixflow_runtime
  using (
    app.current_actor_role() = 'COORDINATOR'
    or (
      app.current_actor_role() = 'TECHNICIAN'
      and exists (
        select 1
        from app.technicians technician
        join app.technician_buildings scope on scope.technician_id = technician.id
        join app.rooms room on room.building_id = scope.building_id
        where technician.user_id = app.current_actor_id()
          and room.id = room_readiness_checks.room_id
      )
    )
  );
create policy readiness_checks_operations_create on app.room_readiness_checks for insert to fixflow_runtime
  with check (
    checked_by = app.current_actor_id()
    and (
      app.current_actor_role() = 'COORDINATOR'
      or (
        app.current_actor_role() = 'TECHNICIAN'
        and exists (
          select 1
          from app.technicians technician
          join app.technician_buildings scope on scope.technician_id = technician.id
          join app.rooms room on room.building_id = scope.building_id
          where technician.user_id = app.current_actor_id()
            and room.id = room_readiness_checks.room_id
        )
      )
    )
  );
create policy readiness_results_operations_read on app.room_readiness_results for select to fixflow_runtime
  using (
    exists (
      select 1 from app.room_readiness_checks check_row
      where check_row.id = check_id
    )
  );
create policy readiness_results_operations_create on app.room_readiness_results for insert to fixflow_runtime
  with check (
    exists (
      select 1 from app.room_readiness_checks check_row
      where check_row.id = check_id and check_row.checked_by = app.current_actor_id()
    )
  );
create policy readiness_issues_operations_read on app.readiness_issue_tickets for select to fixflow_runtime
  using (
    exists (
      select 1
      from app.room_readiness_results result_row
      join app.room_readiness_checks check_row on check_row.id = result_row.check_id
      where result_row.id = readiness_result_id
    )
  );
create policy readiness_issues_operations_create on app.readiness_issue_tickets for insert to fixflow_runtime
  with check (
    exists (
      select 1
      from app.room_readiness_results result_row
      join app.room_readiness_checks check_row on check_row.id = result_row.check_id
      where result_row.id = readiness_result_id and check_row.checked_by = app.current_actor_id()
    )
  );

create policy tickets_readiness_create on app.tickets for insert to fixflow_runtime
  with check (
    app.current_actor_role() in ('COORDINATOR', 'TECHNICIAN')
    and reporter_id = app.current_actor_id()
    and origin_type = 'READINESS'
    and status = 'SUBMITTED'
  );

create policy notifications_readiness_create on app.notifications for insert to fixflow_runtime
  with check (
    app.current_actor_role() in ('COORDINATOR', 'TECHNICIAN')
    and type = 'READINESS_ALERT'
    and resource_type = 'READINESS'
    and exists (
      select 1
      from app.room_readiness_checks check_row
      join app.users recipient on recipient.id = recipient_id and recipient.is_active
      join app.roles role on role.id = recipient.role_id and role.code = 'COORDINATOR'
      where check_row.id = resource_id
        and check_row.checked_by = app.current_actor_id()
    )
  );

grant select, insert, update on app.readiness_templates to fixflow_runtime;
grant select, insert on app.readiness_template_items, app.room_readiness_templates,
  app.room_readiness_checks, app.room_readiness_results, app.readiness_issue_tickets to fixflow_runtime;

insert into app.readiness_templates
  (id, code, name, version, valid_for_minutes, is_active)
values
  ('81000000-0000-4000-8000-000000000001', 'RUANG_KULIAH_STANDAR', 'Kesiapan Ruang Perkuliahan', 1, 480, true)
on conflict (id) do nothing;

-- Template items and equipment types (migration 009) reference these facility
-- categories. seed.sql runs after every migration and `supabase db push` never
-- runs it, so the categories must exist here for a fresh database to build.
insert into app.ticket_categories (id, code, name, service_domain_id) values
  ('40000000-0000-4000-8000-000000000001', 'MEKANIKAL', 'Gangguan Mekanikal', 'd0000000-0000-4000-8000-000000000001'),
  ('40000000-0000-4000-8000-000000000002', 'ELEKTRIKAL', 'Gangguan Elektrikal', 'd0000000-0000-4000-8000-000000000001'),
  ('40000000-0000-4000-8000-000000000003', 'BANGUNAN', 'Kerusakan Bangunan', 'd0000000-0000-4000-8000-000000000001')
on conflict (id) do nothing;

insert into app.readiness_template_items
  (id, template_id, ticket_category_id, code, label, description, is_required, is_critical, sort_order)
values
  ('82000000-0000-4000-8000-000000000001', '81000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', 'PENERANGAN', 'Penerangan berfungsi', 'Lampu utama dapat digunakan dengan aman.', true, true, 10),
  ('82000000-0000-4000-8000-000000000002', '81000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', 'PENDINGIN', 'Pendingin ruangan berfungsi', 'AC atau ventilasi dapat digunakan.', true, false, 20),
  ('82000000-0000-4000-8000-000000000003', '81000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', 'PROYEKTOR', 'Perangkat presentasi berfungsi', 'Proyektor atau layar presentasi dapat digunakan.', true, true, 30),
  ('82000000-0000-4000-8000-000000000004', '81000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000003', 'KEBERSIHAN', 'Ruang bersih dan aman', 'Tidak ada hambatan yang mengganggu kegiatan belajar.', true, false, 40)
on conflict (id) do nothing;

insert into app.room_readiness_templates (room_id, template_id)
select room.id, '81000000-0000-4000-8000-000000000001'
from app.rooms room
where room.is_active
on conflict do nothing;

commit;
