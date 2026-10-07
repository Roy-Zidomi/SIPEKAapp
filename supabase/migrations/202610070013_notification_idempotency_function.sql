begin;

-- PostgreSQL evaluates row visibility for INSERT ... ON CONFLICT. Notification
-- senders intentionally cannot SELECT a recipient's inbox row, so deduplication
-- is handled in an invoker-rights PL/pgSQL exception block instead. The INSERT
-- still passes through every existing RLS policy.
create function app.create_notification_if_absent(
  p_recipient_id uuid,
  p_ticket_id uuid,
  p_assignment_id uuid,
  p_type text,
  p_resource_type text,
  p_resource_id uuid,
  p_event_key text,
  p_title text,
  p_body text,
  p_action_url text
) returns boolean
language plpgsql
security invoker
set search_path = pg_catalog, app
as $$
declare
  violated_constraint text;
begin
  insert into app.notifications
    (recipient_id, ticket_id, assignment_id, type, resource_type, resource_id,
     event_key, title, body, action_url)
  values
    (p_recipient_id, p_ticket_id, p_assignment_id, p_type, p_resource_type,
     p_resource_id, p_event_key, p_title, p_body, p_action_url);
  return true;
exception
  when unique_violation then
    get stacked diagnostics violated_constraint = constraint_name;
    if violated_constraint = 'notifications_event_key_key' then
      return false;
    end if;
    raise;
end
$$;

revoke all on function app.create_notification_if_absent(
  uuid, uuid, uuid, text, text, uuid, text, text, text, text
) from public, anon, authenticated;
grant execute on function app.create_notification_if_absent(
  uuid, uuid, uuid, text, text, uuid, text, text, text, text
) to fixflow_runtime;

commit;
