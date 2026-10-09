begin;

-- The reporter rates a closed ticket once, within 30 days of closing. Ratings
-- are visible to the reporter and to coordinators, who answer for service
-- quality; technicians do not see them.
create table app.ticket_feedback (
  ticket_id uuid primary key references app.tickets(id) on update restrict on delete restrict,
  reporter_id uuid not null references app.users(id) on update restrict on delete restrict,
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or length(btrim(comment)) between 1 and 1000),
  created_at timestamptz not null default clock_timestamp()
);
create index ticket_feedback_created_idx on app.ticket_feedback (created_at desc);

create trigger ticket_feedback_append_only before update or delete on app.ticket_feedback
  for each row execute function app.reject_mutation();

create function app.validate_ticket_feedback() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if not exists (
    select 1 from app.tickets ticket
    where ticket.id = new.ticket_id
      and ticket.reporter_id = new.reporter_id
      and ticket.origin_type = 'USER'
      and ticket.status = 'CLOSED'
      and ticket.closed_at > clock_timestamp() - interval '30 days'
  ) then
    raise exception using errcode = '23514', message = 'Feedback needs a reporter''s own ticket closed within 30 days';
  end if;
  return new;
end
$$;
create trigger ticket_feedback_validate before insert on app.ticket_feedback
  for each row execute function app.validate_ticket_feedback();

alter table app.ticket_feedback enable row level security;
create policy ticket_feedback_read on app.ticket_feedback for select to fixflow_runtime
  using (reporter_id = app.current_actor_id() or app.current_actor_role() = 'COORDINATOR');
create policy ticket_feedback_reporter_create on app.ticket_feedback for insert to fixflow_runtime
  with check (app.current_actor_role() = 'REPORTER' and reporter_id = app.current_actor_id());
grant select, insert on app.ticket_feedback to fixflow_runtime;

commit;
