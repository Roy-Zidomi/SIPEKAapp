begin;

-- Several people often report the same broken AC. Instead of another report,
-- a reporter can follow the open one ("Saya juga mengalami"): they get the
-- same progress notifications as its reporter and see its progress, but never
-- its description, photos or conversation, which stay private to the reporter
-- and the people working on it. Coordinators see how many people are affected.
create table app.ticket_followers (
  ticket_id uuid not null references app.tickets(id) on update restrict on delete restrict,
  user_id uuid not null references app.users(id) on update restrict on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  primary key (ticket_id, user_id)
);
create index ticket_followers_user_idx on app.ticket_followers (user_id, created_at desc);

create function app.can_follow_ticket(p_ticket_id uuid) returns boolean
language sql
stable
security definer
set search_path = pg_catalog, app
as $$
  select app.current_actor_role() = 'REPORTER' and exists (
    select 1 from app.tickets ticket
    where ticket.id = p_ticket_id
      and ticket.reporter_id <> app.current_actor_id()
      and ticket.origin_type <> 'LOAN'
      and ticket.status in ('SUBMITTED', 'NEED_INFORMATION', 'TRIAGED', 'ASSIGNED', 'IN_PROGRESS', 'WAITING', 'RESOLVED')
  )
$$;

alter table app.ticket_followers enable row level security;
create policy ticket_followers_read on app.ticket_followers for select to fixflow_runtime
  using (user_id = app.current_actor_id() or app.current_actor_role() = 'COORDINATOR');
create policy ticket_followers_follow on app.ticket_followers for insert to fixflow_runtime
  with check (user_id = app.current_actor_id() and app.can_follow_ticket(ticket_id));
create policy ticket_followers_unfollow on app.ticket_followers for delete to fixflow_runtime
  using (user_id = app.current_actor_id());
grant select, insert, delete on app.ticket_followers to fixflow_runtime;

-- Open reports in a room, shown while someone writes a new report there. Only
-- the number, title, status and how many people are affected are revealed.
-- Repairs of damaged loan equipment are about an asset, not the room, so they
-- are neither listed nor followable.
create function app.room_open_tickets(p_room_id uuid)
returns table (id uuid, ticket_number text, title text, status text, submitted_at timestamptz, affected integer, is_mine boolean, is_following boolean)
language sql
stable
security definer
set search_path = pg_catalog, app
as $$
  select ticket.id, ticket.ticket_number::text, ticket.title::text, ticket.status::text, ticket.submitted_at,
    1 + (select count(*)::integer from app.ticket_followers follower where follower.ticket_id = ticket.id),
    ticket.reporter_id = app.current_actor_id(),
    exists (select 1 from app.ticket_followers follower where follower.ticket_id = ticket.id and follower.user_id = app.current_actor_id())
  from app.tickets ticket
  where app.current_actor_role() is not null
    and ticket.room_id = p_room_id
    and ticket.origin_type <> 'LOAN'
    and ticket.status in ('SUBMITTED', 'NEED_INFORMATION', 'TRIAGED', 'ASSIGNED', 'IN_PROGRESS', 'WAITING', 'RESOLVED')
  order by ticket.submitted_at desc
  limit 10
$$;

-- The progress of a followed report, for its followers only.
create function app.followed_ticket_summary(p_ticket_id uuid) returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, app
as $$
  select jsonb_build_object(
    'id', ticket.id,
    'ticket_number', ticket.ticket_number,
    'title', ticket.title,
    'status', ticket.status,
    'priority', ticket.priority,
    'building_name', ticket.location_snapshot #>> '{building,name}',
    'room_name', ticket.location_snapshot #>> '{room,name}',
    'service_domain_code', domain.code,
    'submitted_at', ticket.submitted_at,
    'first_triaged_at', ticket.first_triaged_at,
    'first_assigned_at', (select min(assignment.assigned_at) from app.ticket_assignments assignment where assignment.ticket_id = ticket.id),
    'first_started_at', ticket.first_started_at,
    'latest_resolution_at', (select max(resolution.recorded_at) from app.resolutions resolution where resolution.ticket_id = ticket.id),
    'closed_at', ticket.closed_at,
    'terminated_at', ticket.terminated_at,
    'target_at', app.ticket_target_at(ticket.submitted_at, ticket.priority),
    'affected', 1 + (select count(*) from app.ticket_followers follower where follower.ticket_id = ticket.id),
    'followed_at', own.created_at
  )
  from app.ticket_followers own
  join app.tickets ticket on ticket.id = own.ticket_id
  join app.service_domains domain on domain.id = ticket.service_domain_id
  where own.ticket_id = p_ticket_id and own.user_id = app.current_actor_id()
$$;

revoke all on function app.can_follow_ticket(uuid) from public, anon, authenticated;
revoke all on function app.room_open_tickets(uuid) from public, anon, authenticated;
revoke all on function app.followed_ticket_summary(uuid) from public, anon, authenticated;
grant execute on function app.can_follow_ticket(uuid) to fixflow_runtime;
grant execute on function app.room_open_tickets(uuid) to fixflow_runtime;
grant execute on function app.followed_ticket_summary(uuid) to fixflow_runtime;

-- Followers receive whatever the reporter receives.
create or replace function app.ticket_notification_recipient_ids(
  p_ticket_id uuid,
  p_include_reporter boolean,
  p_include_coordinators boolean,
  p_include_technician boolean
) returns table(user_id uuid)
language plpgsql
stable
security definer
set search_path = pg_catalog, app
as $$
begin
  if not exists (
    select 1 from app.tickets ticket
    where ticket.id = p_ticket_id
      and (
        ticket.reporter_id = app.current_actor_id()
        or app.current_actor_role() in ('COORDINATOR', 'ADMIN')
        or exists (
          select 1 from app.ticket_assignments assignment
          join app.technicians technician on technician.id = assignment.internal_technician_id
          where assignment.ticket_id = ticket.id and assignment.status = 'ACTIVE'
            and technician.user_id = app.current_actor_id()
        )
      )
  ) then
    raise exception using errcode = '42501', message = 'Actor cannot address ticket stakeholders';
  end if;

  return query
  select distinct user_row.id
  from app.users user_row
  join app.roles role on role.id = user_row.role_id
  join app.tickets ticket on ticket.id = p_ticket_id
  where user_row.is_active
    and user_row.id <> app.current_actor_id()
    and (
      (p_include_reporter and user_row.id = ticket.reporter_id)
      or (p_include_reporter and exists (
        select 1 from app.ticket_followers follower
        where follower.ticket_id = ticket.id and follower.user_id = user_row.id
      ))
      or (p_include_coordinators and role.code = 'COORDINATOR')
      or (
        p_include_technician and exists (
          select 1 from app.ticket_assignments assignment
          join app.technicians technician on technician.id = assignment.internal_technician_id
          where assignment.ticket_id = ticket.id and assignment.status = 'ACTIVE'
            and technician.user_id = user_row.id
        )
      )
    );
end
$$;

create or replace function app.can_create_ticket_notification(p_ticket_id uuid, p_recipient_id uuid) returns boolean
language sql
stable
security definer
set search_path = pg_catalog, app
as $$
  select exists (
    select 1
    from app.tickets ticket
    join app.users recipient on recipient.id = p_recipient_id and recipient.is_active
    join app.roles recipient_role on recipient_role.id = recipient.role_id
    where ticket.id = p_ticket_id
      and p_recipient_id <> app.current_actor_id()
      and (
        p_recipient_id = ticket.reporter_id
        or recipient_role.code = 'COORDINATOR'
        or exists (
          select 1 from app.ticket_followers follower
          where follower.ticket_id = ticket.id and follower.user_id = p_recipient_id
        )
        or exists (
          select 1
          from app.ticket_assignments recipient_assignment
          join app.technicians recipient_technician
            on recipient_technician.id = recipient_assignment.internal_technician_id
          where recipient_assignment.ticket_id = ticket.id
            and recipient_assignment.status = 'ACTIVE'
            and recipient_technician.user_id = p_recipient_id
        )
      )
      and (
        ticket.reporter_id = app.current_actor_id()
        or app.current_actor_role() in ('COORDINATOR', 'ADMIN')
        or exists (
          select 1
          from app.ticket_assignments actor_assignment
          join app.technicians actor_technician
            on actor_technician.id = actor_assignment.internal_technician_id
          where actor_assignment.ticket_id = ticket.id
            and actor_assignment.status = 'ACTIVE'
            and actor_technician.user_id = app.current_actor_id()
        )
      )
  )
$$;

commit;
