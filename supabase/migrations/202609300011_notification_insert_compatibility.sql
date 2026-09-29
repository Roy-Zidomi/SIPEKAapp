begin;

-- Preserve the original assignment-notification insert contract while newer
-- modules provide their resource metadata explicitly.
create function app.hydrate_notification_defaults() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if new.type = 'ASSIGNMENT' and new.ticket_id is not null and new.assignment_id is not null then
    new.resource_type := coalesce(new.resource_type, 'TICKET');
    new.resource_id := coalesce(new.resource_id, new.ticket_id);
    new.action_url := coalesce(new.action_url, '/app/tickets/' || new.ticket_id::text);
    new.event_key := coalesce(new.event_key, 'ASSIGNMENT:' || new.assignment_id::text);
  end if;
  return new;
end
$$;

create trigger notifications_hydrate_defaults
  before insert on app.notifications
  for each row execute function app.hydrate_notification_defaults();

revoke all on function app.hydrate_notification_defaults() from public, anon, authenticated;

commit;
