begin;

alter table app.notifications
  drop constraint notifications_type_check,
  add constraint notifications_type_check check (type in (
    'ASSIGNMENT', 'TICKET_UPDATE', 'READINESS_ALERT', 'BOOKING_SUBMITTED',
    'BOOKING_DECISION', 'BOOKING_UPDATE', 'LOAN_SUBMITTED', 'LOAN_UPDATE'
  ));

create function app.active_user_ids_for_role(p_role text) returns table(user_id uuid)
language sql
stable
security definer
set search_path = pg_catalog, app
as $$
  select user_row.id
  from app.users user_row
  join app.roles role on role.id = user_row.role_id
  where user_row.is_active and role.code = p_role
    and p_role in ('ADMIN', 'COORDINATOR')
$$;

create function app.ticket_notification_recipient_ids(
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

create table app.push_subscriptions (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references app.users(id) on update restrict on delete cascade,
  endpoint text not null unique check (length(endpoint) between 20 and 4000),
  p256dh text not null check (length(p256dh) between 20 and 500),
  auth_secret text not null check (length(auth_secret) between 8 and 500),
  user_agent varchar(500),
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint push_subscriptions_expiry_check check (expires_at is null or expires_at > created_at)
);
create index push_subscriptions_user_active_idx
  on app.push_subscriptions (user_id, revoked_at, expires_at);

create table app.push_deliveries (
  id uuid primary key default extensions.gen_random_uuid(),
  notification_id uuid not null references app.notifications(id) on update restrict on delete cascade,
  subscription_id uuid not null references app.push_subscriptions(id) on update restrict on delete cascade,
  status varchar(16) not null default 'PENDING',
  attempts integer not null default 0 check (attempts between 0 and 10),
  available_at timestamptz not null default clock_timestamp(),
  claimed_at timestamptz,
  delivered_at timestamptz,
  last_error varchar(500),
  created_at timestamptz not null default clock_timestamp(),
  unique (notification_id, subscription_id),
  constraint push_deliveries_status_check check (status in ('PENDING', 'PROCESSING', 'DELIVERED', 'FAILED')),
  constraint push_deliveries_delivered_shape_check check (
    (status = 'DELIVERED' and delivered_at is not null)
    or (status <> 'DELIVERED' and delivered_at is null)
  )
);
create index push_deliveries_dispatch_idx
  on app.push_deliveries (status, available_at, created_at)
  where status in ('PENDING', 'PROCESSING');

create trigger push_subscriptions_set_updated_at
  before update on app.push_subscriptions
  for each row execute function app.set_updated_at();

create function app.protect_push_subscription() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if new.user_id is distinct from old.user_id
    or new.endpoint is distinct from old.endpoint
    or new.created_at is distinct from old.created_at then
    raise exception using errcode = '23000', message = 'Push subscription identity is immutable';
  end if;
  return new;
end
$$;
create trigger push_subscriptions_protect
  before update on app.push_subscriptions
  for each row execute function app.protect_push_subscription();

create function app.queue_notification_push() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  insert into app.push_deliveries (notification_id, subscription_id)
  select new.id, subscription.id
  from app.push_subscriptions subscription
  where subscription.user_id = new.recipient_id
    and subscription.revoked_at is null
    and (subscription.expires_at is null or subscription.expires_at > clock_timestamp())
  on conflict do nothing;
  return new;
end
$$;
create trigger notifications_queue_push
  after insert on app.notifications
  for each row execute function app.queue_notification_push();

alter table app.push_subscriptions enable row level security;
alter table app.push_deliveries enable row level security;

create policy push_subscriptions_owner_read on app.push_subscriptions for select to fixflow_runtime
  using (user_id = app.current_actor_id());
create policy push_subscriptions_owner_create on app.push_subscriptions for insert to fixflow_runtime
  with check (user_id = app.current_actor_id() and revoked_at is null);
create policy push_subscriptions_owner_update on app.push_subscriptions for update to fixflow_runtime
  using (user_id = app.current_actor_id())
  with check (user_id = app.current_actor_id());
create policy push_subscriptions_owner_delete on app.push_subscriptions for delete to fixflow_runtime
  using (user_id = app.current_actor_id());

create policy notifications_ticket_update_create on app.notifications for insert to fixflow_runtime
  with check (
    type = 'TICKET_UPDATE'
    and resource_type = 'TICKET'
    and ticket_id = resource_id
    and recipient_id <> app.current_actor_id()
    and recipient_id in (
      select user_id
      from app.ticket_notification_recipient_ids(resource_id, true, true, true)
    )
  );

drop policy notifications_booking_create on app.notifications;
create policy notifications_booking_create on app.notifications for insert to fixflow_runtime
  with check (
    resource_type = 'BOOKING'
    and exists (
      select 1 from app.bookings booking
      where booking.id = resource_id
        and (
          (
            app.current_actor_role() = 'REPORTER'
            and type in ('BOOKING_SUBMITTED', 'BOOKING_UPDATE')
            and booking.requester_id = app.current_actor_id()
            and recipient_id in (select user_id from app.active_user_ids_for_role('ADMIN'))
          )
          or (
            app.current_actor_role() = 'ADMIN'
            and type = 'BOOKING_DECISION'
            and recipient_id = booking.requester_id
          )
        )
    )
  );

drop policy notifications_loan_create on app.notifications;
create policy notifications_loan_create on app.notifications for insert to fixflow_runtime
  with check (
    resource_type = 'LOAN'
    and exists (
      select 1 from app.loan_requests loan
      where loan.id = resource_id
        and (
          (
            app.current_actor_role() = 'REPORTER'
            and type in ('LOAN_SUBMITTED', 'LOAN_UPDATE')
            and loan.requester_id = app.current_actor_id()
            and recipient_id in (select user_id from app.active_user_ids_for_role('ADMIN'))
          )
          or (
            app.current_actor_role() = 'ADMIN'
            and type = 'LOAN_UPDATE'
            and recipient_id = loan.requester_id
          )
        )
    )
  );

drop policy notifications_readiness_create on app.notifications;
create policy notifications_readiness_create on app.notifications for insert to fixflow_runtime
  with check (
    app.current_actor_role() in ('COORDINATOR', 'TECHNICIAN')
    and type = 'READINESS_ALERT'
    and resource_type = 'READINESS'
    and recipient_id in (select user_id from app.active_user_ids_for_role('COORDINATOR'))
    and exists (
      select 1 from app.room_readiness_checks check_row
      where check_row.id = resource_id and check_row.checked_by = app.current_actor_id()
    )
  );

revoke all on function app.protect_push_subscription() from public, anon, authenticated;
revoke all on function app.queue_notification_push() from public, anon, authenticated;
revoke all on function app.active_user_ids_for_role(text) from public, anon, authenticated;
revoke all on function app.ticket_notification_recipient_ids(uuid, boolean, boolean, boolean) from public, anon, authenticated;
grant execute on function app.active_user_ids_for_role(text) to fixflow_runtime;
grant execute on function app.ticket_notification_recipient_ids(uuid, boolean, boolean, boolean) to fixflow_runtime;
grant select, insert, update, delete on app.push_subscriptions to fixflow_runtime;

commit;
