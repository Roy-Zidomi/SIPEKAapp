begin;

-- An announcement can name the report that tracks the problem, so people hit by
-- it can follow that report for its progress instead of filing another one.
-- Only a coordinator links a report (Admins cannot read reports); the
-- application checks that it is still open when it is linked.
alter table app.service_announcements
  add column ticket_id uuid references app.tickets(id) on update restrict on delete restrict;
create index service_announcements_ticket_idx on app.service_announcements (ticket_id) where ticket_id is not null;

-- What a reader of an announcement may learn about its report: the number, the
-- status, and whether they filed it, follow it, or may follow it. Ticket RLS is
-- not widened; the function answers only for reports an announcement links.
create function app.announcement_ticket(p_ticket_id uuid)
returns table (id uuid, ticket_number text, status text, is_mine boolean, is_following boolean, can_follow boolean)
language sql
stable
security definer
set search_path = pg_catalog, app
as $$
  select ticket.id, ticket.ticket_number::text, ticket.status::text,
    ticket.reporter_id = app.current_actor_id(),
    exists (
      select 1 from app.ticket_followers follower
      where follower.ticket_id = ticket.id and follower.user_id = app.current_actor_id()
    ),
    app.can_follow_ticket(ticket.id)
  from app.tickets ticket
  where ticket.id = p_ticket_id
    and app.current_actor_role() is not null
    and exists (select 1 from app.service_announcements announcement where announcement.ticket_id = ticket.id)
$$;

revoke all on function app.announcement_ticket(uuid) from public, anon, authenticated;
grant execute on function app.announcement_ticket(uuid) to fixflow_runtime;

commit;
