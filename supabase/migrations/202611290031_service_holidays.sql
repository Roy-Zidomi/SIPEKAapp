begin;

-- Campus days off (national holidays, collective leave, campus breaks) that an
-- Admin records so working-day targets skip them as they skip Saturday and
-- Sunday. As with every target rule (PRD FR-021, BR-023), a holiday only
-- affects due times computed after it is saved: tickets that already have a
-- due time keep it, and a coordinator can revise one with a reason. A holiday
-- that has passed stays as history, which the application enforces.
create table app.service_holidays (
  holiday_date date primary key,
  name varchar(120) not null check (char_length(btrim(name)) between 3 and 120),
  created_by uuid not null references app.users(id) on update restrict on delete restrict,
  created_at timestamptz not null default clock_timestamp()
);

alter table app.service_holidays enable row level security;
create policy service_holidays_read on app.service_holidays for select to fixflow_runtime
  using (app.current_actor_role() is not null);
create policy service_holidays_admin_insert on app.service_holidays for insert to fixflow_runtime
  with check (app.current_actor_role() = 'ADMIN' and created_by = app.current_actor_id());
create policy service_holidays_admin_delete on app.service_holidays for delete to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN');
grant select, insert, delete on app.service_holidays to fixflow_runtime;

-- Working days skip recorded holidays as well as weekends, still keeping the
-- wall-clock time: with Monday a holiday, a report filed on Friday 10.00 with
-- one working day is due on Tuesday 10.00. The existing grants stay in place.
create or replace function app.add_working_days(p_from timestamptz, p_days integer) returns timestamptz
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
    if extract(isodow from local_time) < 6
      and not exists (select 1 from app.service_holidays holiday where holiday.holiday_date = local_time::date) then
      remaining := remaining - 1;
    end if;
  end loop;
  return local_time at time zone zone;
end
$$;

commit;
