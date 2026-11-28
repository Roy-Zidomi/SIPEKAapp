begin;

-- PRD FR-014 lets a reporter cancel their own report until someone is
-- assigned: SUBMITTED, NEED_INFORMATION and TRIAGED. The reporter update
-- policy and the transition trigger stopped at NEED_INFORMATION, so a triaged
-- report could only be withdrawn by a coordinator. Once a handler is assigned,
-- cancelling stays with coordinators. Only the reporter clauses change.
alter policy tickets_reporter_update on app.tickets
  using (
    app.current_actor_role() = 'REPORTER' and reporter_id = app.current_actor_id()
    and status in ('SUBMITTED', 'NEED_INFORMATION', 'TRIAGED')
  )
  with check (reporter_id = app.current_actor_id());

create or replace function app.enforce_ticket_transition() returns trigger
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
    or (old.status in ('SUBMITTED', 'NEED_INFORMATION', 'TRIAGED') and new.status = 'CANCELLED')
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

commit;
