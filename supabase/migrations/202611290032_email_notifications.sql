begin;

-- Email copies of in-app notifications, sent through the operator's SMTP
-- provider. An external channel needs the recipient's consent (PRD section 28),
-- so each person opts in and nothing is queued for anyone who has not. The
-- message carries only the notification title and a link; details stay behind
-- sign-in, as with Web Push.
create table app.notification_preferences (
  user_id uuid primary key references app.users(id) on update restrict on delete cascade,
  email_enabled boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);

create trigger notification_preferences_set_updated_at
  before update on app.notification_preferences
  for each row execute function app.set_updated_at();

alter table app.notification_preferences enable row level security;
create policy notification_preferences_owner_read on app.notification_preferences for select to fixflow_runtime
  using (user_id = app.current_actor_id());
create policy notification_preferences_owner_create on app.notification_preferences for insert to fixflow_runtime
  with check (user_id = app.current_actor_id());
create policy notification_preferences_owner_update on app.notification_preferences for update to fixflow_runtime
  using (user_id = app.current_actor_id())
  with check (user_id = app.current_actor_id());
grant select, insert, update on app.notification_preferences to fixflow_runtime;

-- One delivery per notification. The dispatcher, which runs as the database
-- owner after each request and in the daily jobs, reads the address and the
-- preference again when it sends, so a change of either is honoured.
create table app.email_deliveries (
  id uuid primary key default extensions.gen_random_uuid(),
  notification_id uuid not null unique references app.notifications(id) on update restrict on delete cascade,
  status varchar(16) not null default 'PENDING',
  attempts integer not null default 0 check (attempts between 0 and 10),
  available_at timestamptz not null default clock_timestamp(),
  claimed_at timestamptz,
  sent_at timestamptz,
  last_error varchar(500),
  created_at timestamptz not null default clock_timestamp(),
  constraint email_deliveries_status_check check (status in ('PENDING', 'PROCESSING', 'SENT', 'FAILED', 'SKIPPED')),
  constraint email_deliveries_sent_shape_check check ((status = 'SENT') = (sent_at is not null))
);
create index email_deliveries_dispatch_idx
  on app.email_deliveries (status, available_at, created_at)
  where status in ('PENDING', 'PROCESSING');

-- Queued in the transaction that creates the notification, so an action that
-- rolls back sends nothing.
create function app.queue_notification_email() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  insert into app.email_deliveries (notification_id)
  select new.id
  from app.notification_preferences preference
  join app.users recipient on recipient.id = preference.user_id
  where preference.user_id = new.recipient_id
    and preference.email_enabled
    and recipient.is_active
  on conflict (notification_id) do nothing;
  return new;
end
$$;
create trigger notifications_queue_email
  after insert on app.notifications
  for each row execute function app.queue_notification_email();

-- Admins see the outbox counts on the monitoring panel; addresses and message
-- contents are not stored here.
alter table app.email_deliveries enable row level security;
create policy email_deliveries_admin_read on app.email_deliveries for select to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN');
grant select on app.email_deliveries to fixflow_runtime;

revoke all on function app.queue_notification_email() from public, anon, authenticated;

commit;
