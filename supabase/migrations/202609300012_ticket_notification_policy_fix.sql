begin;

create function app.can_create_ticket_notification(p_ticket_id uuid, p_recipient_id uuid) returns boolean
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

drop policy notifications_ticket_update_create on app.notifications;
create policy notifications_ticket_update_create on app.notifications for insert to fixflow_runtime
  with check (
    type = 'TICKET_UPDATE'
    and resource_type = 'TICKET'
    and ticket_id = resource_id
    and app.can_create_ticket_notification(resource_id, recipient_id)
  );

revoke all on function app.can_create_ticket_notification(uuid, uuid) from public, anon, authenticated;
grant execute on function app.can_create_ticket_notification(uuid, uuid) to fixflow_runtime;

commit;
