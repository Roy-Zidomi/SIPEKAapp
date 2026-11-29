begin;

-- Notices about known service disruptions and planned maintenance, such as
-- "Wi-Fi GKU sedang gangguan". Coordinators and Admins publish them; everyone
-- signed in sees the ones in force on every page and next to the report,
-- helpdesk and room forms, so a known problem is not reported again. They are
-- shown, not sent: no notification, push or email per account.
--
-- A notice applies to one building or the whole campus, and optionally to one
-- service domain. It is in force from starts_at until ends_at, or until a
-- coordinator ends it earlier; a notice that has ended stays as history and can
-- no longer change.
create table app.service_announcements (
  id uuid primary key default extensions.gen_random_uuid(),
  kind varchar(16) not null,
  title varchar(160) not null,
  body text not null default '',
  building_id uuid references app.buildings(id) on update restrict on delete restrict,
  service_domain_id uuid references app.service_domains(id) on update restrict on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  ended_at timestamptz,
  ended_by uuid references app.users(id) on update restrict on delete restrict,
  end_note varchar(500),
  created_by uuid not null references app.users(id) on update restrict on delete restrict,
  updated_by uuid not null references app.users(id) on update restrict on delete restrict,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint service_announcements_kind_check check (kind in ('DISRUPTION', 'MAINTENANCE', 'INFO')),
  constraint service_announcements_title_check check (char_length(btrim(title)) between 5 and 160),
  constraint service_announcements_body_check check (char_length(body) <= 2000),
  constraint service_announcements_window_check check (ends_at > starts_at and ends_at <= starts_at + interval '31 days'),
  constraint service_announcements_end_check check (
    (ended_at is null) = (ended_by is null)
    and (end_note is null or ended_at is not null)
    and (end_note is null or char_length(btrim(end_note)) between 3 and 500)
  )
);
create index service_announcements_open_idx on app.service_announcements (ends_at) where ended_at is null;
create index service_announcements_created_idx on app.service_announcements (created_at desc);

create trigger service_announcements_set_updated_at
  before update on app.service_announcements
  for each row execute function app.set_updated_at();

create function app.protect_service_announcement() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if old.ended_at is not null then
    raise exception using errcode = '23000', message = 'An ended announcement cannot change';
  end if;
  if new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception using errcode = '23000', message = 'Announcement authorship is immutable';
  end if;
  return new;
end
$$;
create trigger service_announcements_protect
  before update on app.service_announcements
  for each row execute function app.protect_service_announcement();

alter table app.service_announcements enable row level security;
create policy service_announcements_read on app.service_announcements for select to fixflow_runtime
  using (app.current_actor_role() is not null);
create policy service_announcements_staff_create on app.service_announcements for insert to fixflow_runtime
  with check (
    app.current_actor_role() in ('COORDINATOR', 'ADMIN')
    and created_by = app.current_actor_id()
    and updated_by = app.current_actor_id()
    and ended_at is null
  );
create policy service_announcements_staff_update on app.service_announcements for update to fixflow_runtime
  using (app.current_actor_role() in ('COORDINATOR', 'ADMIN'))
  with check (
    app.current_actor_role() in ('COORDINATOR', 'ADMIN')
    and updated_by = app.current_actor_id()
    and (ended_by is null or ended_by = app.current_actor_id())
  );
grant select, insert, update on app.service_announcements to fixflow_runtime;

revoke all on function app.protect_service_announcement() from public, anon, authenticated;

commit;
