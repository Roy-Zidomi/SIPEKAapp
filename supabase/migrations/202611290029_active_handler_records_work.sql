begin;

-- PRD BR-011: work on a ticket is recorded by its active handler only. The
-- assigned technician starts, pauses, resumes, logs and resolves internal work;
-- a coordinator does so for vendor work, which has no account, and never for
-- internal work on a technician's behalf. The database checked roles only, so
-- a coordinator could record internal work and then verify their own result,
-- and a technician check lived in the application alone. The work transitions,
-- work logs and resolutions now all ask app.can_record_work().
create function app.can_record_work(target_assignment uuid, recorder uuid) returns boolean
language sql stable security definer
set search_path = pg_catalog, app
as $$
  select exists (
    select 1
    from app.ticket_assignments assignment
    join app.users person on person.id = recorder and person.is_active
    join app.roles role on role.id = person.role_id
    left join app.technicians technician on technician.id = assignment.internal_technician_id
    where assignment.id = target_assignment
      and assignment.status = 'ACTIVE'
      and case assignment.handler_type
        when 'INTERNAL' then role.code = 'TECHNICIAN' and technician.user_id = recorder
        when 'EXTERNAL' then role.code = 'COORDINATOR'
        else false
      end
  )
$$;
revoke all on function app.can_record_work(uuid, uuid) from public, anon, authenticated;
grant execute on function app.can_record_work(uuid, uuid) to fixflow_runtime;

-- Same as migration 028 plus the final check on work transitions. Verification
-- (RESOLVED to IN_PROGRESS), reassignment and cancellation are not work.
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

  if actor_role is not null and (
    (old.status = 'ASSIGNED' and new.status = 'IN_PROGRESS')
    or (old.status = 'IN_PROGRESS' and new.status in ('WAITING', 'RESOLVED'))
    or (old.status = 'WAITING' and new.status = 'IN_PROGRESS')
  ) and not exists (
    select 1 from app.ticket_assignments assignment
    where assignment.ticket_id = new.id and assignment.status = 'ACTIVE'
      and app.can_record_work(assignment.id, app.current_actor_id())
  ) then
    raise exception using errcode = '42501', message = 'Only the active handler can record work on this ticket';
  end if;
  return new;
end
$$;

create or replace function app.validate_work_log() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if not exists (select 1 from app.ticket_assignments a where a.id = new.assignment_id and a.status = 'ACTIVE') then
    raise exception using errcode = '23514', message = 'Work log requires an active assignment';
  end if;
  if not app.can_record_work(new.assignment_id, new.recorded_by) then
    raise exception using errcode = '42501', message = 'Only the active handler can record work on this assignment';
  end if;
  if new.corrects_work_log_id is not null and not exists (
    select 1 from app.work_logs w where w.id = new.corrects_work_log_id and w.assignment_id = new.assignment_id
  ) then
    raise exception using errcode = '23514', message = 'Correction must target a work log on the same assignment';
  end if;
  return new;
end
$$;

create or replace function app.validate_resolution() returns trigger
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
  if not app.can_record_work(new.assignment_id, new.recorded_by) then
    raise exception using errcode = '42501', message = 'Only the active handler can record work on this assignment';
  end if;
  return new;
end
$$;

commit;
