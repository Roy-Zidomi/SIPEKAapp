begin;

-- Inside a policy subquery an unqualified column resolves to the subquery's own
-- FROM items before the row being checked. app.bookings has resource_id and
-- app.ticket_assignments has ticket_id, so the previous predicates compared
-- those tables with themselves: every booking notification was rejected (and
-- aborted the booking transaction), and assignment notifications never checked
-- their ticket_id. Columns of the checked row are now qualified explicitly.
drop policy notifications_booking_create on app.notifications;
create policy notifications_booking_create on app.notifications for insert to fixflow_runtime
  with check (
    notifications.resource_type = 'BOOKING'
    and exists (
      select 1 from app.bookings booking
      where booking.id = notifications.resource_id
        and (
          (
            app.current_actor_role() = 'REPORTER'
            and notifications.type in ('BOOKING_SUBMITTED', 'BOOKING_UPDATE')
            and booking.requester_id = app.current_actor_id()
            and notifications.recipient_id in (select user_id from app.active_user_ids_for_role('ADMIN'))
          )
          or (
            app.current_actor_role() = 'ADMIN'
            and notifications.type = 'BOOKING_DECISION'
            and notifications.recipient_id = booking.requester_id
          )
        )
    )
  );

drop policy notifications_coordinator_create on app.notifications;
create policy notifications_coordinator_create on app.notifications for insert to fixflow_runtime
  with check (
    app.current_actor_role() = 'COORDINATOR'
    and exists (
      select 1
      from app.ticket_assignments assignment
      join app.technicians technician on technician.id = assignment.internal_technician_id
      where assignment.id = notifications.assignment_id
        and assignment.ticket_id = notifications.ticket_id
        and technician.user_id = notifications.recipient_id
    )
  );

-- INSERT ... RETURNING requires the new row to pass a SELECT policy. ADMIN had
-- no SELECT policy on tickets, so a damaged loan return could not create its
-- follow-up ticket. TECHNICIAN relied on can_read_ticket(), which looks the row
-- up in app.tickets where the statement inserting it cannot see it yet, so a
-- critical readiness finding could not create its ticket either. Both
-- predicates are evaluated on the row itself.
create policy tickets_system_origin_read on app.tickets for select to fixflow_runtime using (
  (app.current_actor_role() = 'ADMIN' and origin_type = 'LOAN')
  or (
    app.current_actor_role() = 'TECHNICIAN'
    and origin_type in ('READINESS', 'LOAN')
    and reporter_id = app.current_actor_id()
  )
);

commit;
