begin;

-- Admins now browse app.activity_logs newest first, optionally narrowed to one
-- person. The existing indexes lead with the action or the ticket, so the plain
-- newest-first page and the actor filter would otherwise scan the whole log.
create index activity_logs_created_idx on app.activity_logs (created_at desc, id desc);
create index activity_logs_actor_time_idx on app.activity_logs (actor_id, created_at desc) where actor_id is not null;

commit;
