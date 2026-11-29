begin;

-- PRD FR-022 / BR-024: a coordinator closes a new report that repeats one
-- already in the queue. The source becomes REJECTED with a reference to the
-- main report; nothing is merged, and its reporter gains no access to the main
-- report beyond a safe summary.
alter table app.tickets
  add column duplicate_of_ticket_id uuid references app.tickets(id) on update restrict on delete restrict,
  add constraint tickets_duplicate_check check (
    duplicate_of_ticket_id is null or (duplicate_of_ticket_id <> id and status = 'REJECTED')
  );

create index tickets_duplicate_of_idx on app.tickets (duplicate_of_ticket_id) where duplicate_of_ticket_id is not null;

-- A reference is set once, on a SUBMITTED report, towards an open report of
-- the same service that is not itself a duplicate. The main report is locked
-- so two coordinators marking two reports as duplicates of each other at the
-- same moment cannot create a cycle: the second one sees the first REJECTED.
create function app.validate_duplicate_reference() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare target app.tickets%rowtype;
begin
  if tg_op = 'INSERT' then
    if new.duplicate_of_ticket_id is not null then
      raise exception using errcode = '23514', message = 'A new ticket cannot start as a duplicate';
    end if;
    return new;
  end if;

  if new.duplicate_of_ticket_id is not distinct from old.duplicate_of_ticket_id then
    return new;
  end if;
  if old.duplicate_of_ticket_id is not null then
    raise exception using errcode = '23514', message = 'Duplicate reference cannot change';
  end if;
  if old.status <> 'SUBMITTED' or new.status <> 'REJECTED' then
    raise exception using errcode = '23514', message = 'Only a submitted ticket can be rejected as a duplicate';
  end if;

  select * into target from app.tickets where id = new.duplicate_of_ticket_id for share;
  if not found
    or target.id = new.id
    or target.status in ('CLOSED', 'REJECTED', 'CANCELLED')
    or target.duplicate_of_ticket_id is not null
    or target.service_domain_id <> new.service_domain_id
  then
    raise exception using errcode = '23514', message = 'Duplicate must point to an open ticket of the same service';
  end if;
  return new;
end
$$;
create trigger tickets_validate_duplicate before insert or update of duplicate_of_ticket_id on app.tickets
  for each row execute function app.validate_duplicate_reference();

-- What the reporter of a duplicate may see of the main report: its number,
-- title and status, whether it is theirs, and whether they may follow it.
-- Never the description, photos, conversation or reporter.
create function app.duplicate_target_summary(p_ticket_id uuid) returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, app
as $$
  select jsonb_build_object(
    'id', target.id,
    'ticket_number', target.ticket_number,
    'title', target.title,
    'status', target.status,
    'is_mine', target.reporter_id = app.current_actor_id(),
    'is_following', exists (
      select 1 from app.ticket_followers follower
      where follower.ticket_id = target.id and follower.user_id = app.current_actor_id()
    ),
    'can_follow', app.can_follow_ticket(target.id)
  )
  from app.tickets source
  join app.tickets target on target.id = source.duplicate_of_ticket_id
  where source.id = p_ticket_id and app.can_read_ticket(source.id)
$$;
revoke all on function app.validate_duplicate_reference() from public, anon, authenticated;
revoke all on function app.duplicate_target_summary(uuid) from public, anon, authenticated;
grant execute on function app.duplicate_target_summary(uuid) to fixflow_runtime;

commit;
