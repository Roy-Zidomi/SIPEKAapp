begin;

-- Target resolution time per priority, counted from submission. Critical work
-- runs on the clock; the others count campus working days (Monday to Friday,
-- public holidays not excluded; waiting does not pause the clock). As the PRD
-- requires (FR-021, BR-023), the due time is copied onto the ticket when it gets
-- a priority, so a later rule change never moves an existing deadline; only a
-- coordinator's revision with a reason does.
create table app.priority_targets (
  priority varchar(16) primary key,
  target_hours integer check (target_hours between 1 and 720),
  target_working_days integer check (target_working_days between 1 and 60),
  updated_by uuid references app.users(id) on update restrict on delete restrict,
  updated_at timestamptz not null default clock_timestamp(),
  constraint priority_targets_priority_check check (priority in ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  constraint priority_targets_unit_check check ((target_hours is null) <> (target_working_days is null))
);

insert into app.priority_targets (priority, target_hours, target_working_days) values
  ('CRITICAL', 4, null),
  ('HIGH', null, 1),
  ('MEDIUM', null, 3),
  ('LOW', null, 7)
on conflict (priority) do nothing;

create trigger priority_targets_set_updated_at before update on app.priority_targets
  for each row execute function app.set_updated_at();

alter table app.priority_targets enable row level security;
create policy priority_targets_read on app.priority_targets for select to fixflow_runtime
  using (app.current_actor_role() is not null);
create policy priority_targets_admin_update on app.priority_targets for update to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN')
  with check (app.current_actor_role() = 'ADMIN' and updated_by = app.current_actor_id());
grant select, update on app.priority_targets to fixflow_runtime;

-- Adds working days in campus time, keeping the wall-clock time: a report
-- filed on Friday 10.00 with one working day is due on Monday 10.00.
create function app.add_working_days(p_from timestamptz, p_days integer) returns timestamptz
language plpgsql
stable
security definer
set search_path = pg_catalog, app
as $$
declare
  zone text := coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta');
  local_time timestamp := p_from at time zone zone;
  remaining integer := p_days;
begin
  while remaining > 0 loop
    local_time := local_time + interval '1 day';
    if extract(isodow from local_time) < 6 then
      remaining := remaining - 1;
    end if;
  end loop;
  return local_time at time zone zone;
end
$$;

create function app.ticket_target_at(p_submitted_at timestamptz, p_priority text) returns timestamptz
language sql
stable
security definer
set search_path = pg_catalog, app
as $$
  select case
    when target.target_hours is not null then p_submitted_at + target.target_hours * interval '1 hour'
    else app.add_working_days(p_submitted_at, target.target_working_days)
  end
  from app.priority_targets target
  where target.priority = p_priority
$$;

alter table app.tickets
  add column target_due_at timestamptz,
  add column target_basis varchar(60);
create index tickets_open_target_idx on app.tickets (target_due_at)
  where status in ('SUBMITTED', 'NEED_INFORMATION', 'TRIAGED', 'ASSIGNED', 'IN_PROGRESS', 'WAITING', 'RESOLVED');

create function app.describe_priority_target(p_priority text) returns text
language sql
stable
security definer
set search_path = pg_catalog, app
as $$
  select case when target.target_hours is not null then target.target_hours || ' jam' else target.target_working_days || ' hari kerja' end
  from app.priority_targets target
  where target.priority = p_priority
$$;

-- Fills the snapshot the first time a ticket has a priority, and again when the
-- priority itself changes without an explicit target revision.
create function app.snapshot_ticket_target() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if new.priority is not null and (
    new.target_due_at is null
    or (tg_op = 'UPDATE' and new.priority is distinct from old.priority and new.target_due_at is not distinct from old.target_due_at)
  ) then
    new.target_due_at := app.ticket_target_at(new.submitted_at, new.priority);
    new.target_basis := app.describe_priority_target(new.priority);
  end if;
  return new;
end
$$;
create trigger tickets_snapshot_target before insert or update on app.tickets
  for each row execute function app.snapshot_ticket_target();

-- Tickets already triaged get their snapshot from the targets in force today.
alter table app.tickets disable trigger user;
update app.tickets
set target_due_at = app.ticket_target_at(submitted_at, priority),
  target_basis = app.describe_priority_target(priority)
where priority is not null and target_due_at is null;
alter table app.tickets enable trigger user;

revoke all on function app.describe_priority_target(text) from public, anon, authenticated;
grant execute on function app.describe_priority_target(text) to fixflow_runtime;
revoke all on function app.add_working_days(timestamptz, integer) from public, anon, authenticated;
revoke all on function app.ticket_target_at(timestamptz, text) from public, anon, authenticated;
grant execute on function app.add_working_days(timestamptz, integer) to fixflow_runtime;
grant execute on function app.ticket_target_at(timestamptz, text) to fixflow_runtime;

commit;
