begin;

-- Requests nobody acts on stayed open forever: pending bookings and loans
-- cluttered the Admin queue after their time had passed, approved loans that
-- were never picked up kept their assets RESERVED, and checked-in bookings never
-- completed. A scheduled job now closes them. It runs without an actor, so the
-- transition triggers accept actor-less updates only for these closing moves.

alter table app.bookings
  drop constraint bookings_status_check,
  add constraint bookings_status_check check (status in (
    'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'CHECKED_IN', 'COMPLETED', 'NO_SHOW', 'EXPIRED'
  )),
  drop constraint bookings_decision_shape_check,
  add constraint bookings_decision_shape_check check (
    (status = 'REJECTED' and decided_by is not null and decided_at is not null and length(btrim(decision_reason)) >= 3)
    or (status in ('APPROVED', 'CHECKED_IN', 'COMPLETED', 'NO_SHOW') and decided_by is not null and decided_at is not null)
    or (status in ('PENDING_APPROVAL', 'CANCELLED', 'EXPIRED'))
  );

alter table app.booking_histories
  drop constraint booking_histories_from_check,
  add constraint booking_histories_from_check check (from_status is null or from_status in (
    'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'CHECKED_IN', 'COMPLETED', 'NO_SHOW', 'EXPIRED'
  )),
  drop constraint booking_histories_to_check,
  add constraint booking_histories_to_check check (to_status in (
    'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'CHECKED_IN', 'COMPLETED', 'NO_SHOW', 'EXPIRED'
  )),
  alter column changed_by drop not null,
  add constraint booking_histories_actor_check check (
    changed_by is not null or to_status in ('EXPIRED', 'NO_SHOW', 'COMPLETED')
  );

create or replace function app.enforce_booking_transition() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare
  actor_role text;
  valid boolean := false;
begin
  if new.version <> old.version + 1 then
    raise exception using errcode = '40001', message = 'Booking version must increment by exactly one';
  end if;
  if new.resource_id is distinct from old.resource_id
    or new.requester_id is distinct from old.requester_id
    or new.purpose is distinct from old.purpose
    or new.participant_count is distinct from old.participant_count
    or new.starts_at is distinct from old.starts_at
    or new.ends_at is distinct from old.ends_at then
    raise exception using errcode = '23000', message = 'Booking request identity is immutable';
  end if;
  if new.status = old.status then
    raise exception using errcode = '23000', message = 'Booking update requires a status transition';
  end if;

  valid := case old.status
    when 'PENDING_APPROVAL' then new.status in ('APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED')
    when 'APPROVED' then new.status in ('CHECKED_IN', 'CANCELLED', 'NO_SHOW')
    when 'CHECKED_IN' then new.status = 'COMPLETED'
    else false
  end;
  if not valid then
    raise exception using errcode = '23514', message = 'Invalid booking status transition';
  end if;

  if app.current_actor_id() is null then
    if new.status not in ('EXPIRED', 'NO_SHOW', 'COMPLETED') then
      raise exception using errcode = '42501', message = 'Automation can only close bookings';
    end if;
    return new;
  end if;

  actor_role := app.current_actor_role();
  if new.status = 'EXPIRED' then
    raise exception using errcode = '42501', message = 'Only automation can expire bookings';
  elsif actor_role = 'REPORTER' and not (
    (new.requester_id = app.current_actor_id() and new.status = 'CANCELLED')
    or (new.requester_id = app.current_actor_id() and old.status = 'APPROVED' and new.status = 'CHECKED_IN')
  ) then
    raise exception using errcode = '42501', message = 'Reporter cannot perform booking transition';
  elsif actor_role = 'ADMIN' and new.status not in ('APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED', 'NO_SHOW') then
    raise exception using errcode = '42501', message = 'Admin cannot perform booking transition';
  elsif actor_role is null or actor_role not in ('REPORTER', 'ADMIN') then
    raise exception using errcode = '42501', message = 'Actor role cannot change booking status';
  end if;
  return new;
end
$$;

alter table app.loan_requests
  drop constraint loan_requests_status_check,
  add constraint loan_requests_status_check check (status in (
    'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'ON_LOAN', 'RETURNED', 'RETURNED_WITH_ISSUE', 'EXPIRED'
  )),
  drop constraint loan_requests_decision_shape_check,
  add constraint loan_requests_decision_shape_check check (
    (status = 'REJECTED' and decided_by is not null and decided_at is not null and length(btrim(decision_reason)) >= 3)
    or (status in ('APPROVED', 'ON_LOAN', 'RETURNED', 'RETURNED_WITH_ISSUE') and decided_by is not null and decided_at is not null)
    or status in ('PENDING_APPROVAL', 'CANCELLED', 'EXPIRED')
  );

alter table app.loan_events
  drop constraint loan_events_type_check,
  add constraint loan_events_type_check check (event_type in (
    'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'CHECKED_OUT', 'RETURNED', 'EXPIRED'
  )),
  alter column actor_id drop not null,
  add constraint loan_events_actor_check check (actor_id is not null or event_type = 'EXPIRED');

create or replace function app.enforce_loan_transition() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare
  actor_role text;
  valid boolean := false;
begin
  if new.version <> old.version + 1 then
    raise exception using errcode = '40001', message = 'Loan version must increment by exactly one';
  end if;
  if new.requester_id is distinct from old.requester_id
    or new.purpose is distinct from old.purpose
    or new.needed_from is distinct from old.needed_from
    or new.due_at is distinct from old.due_at then
    raise exception using errcode = '23000', message = 'Loan request identity is immutable';
  end if;
  if new.status = old.status then
    raise exception using errcode = '23000', message = 'Loan update requires a status transition';
  end if;
  valid := case old.status
    when 'PENDING_APPROVAL' then new.status in ('APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED')
    when 'APPROVED' then new.status in ('ON_LOAN', 'CANCELLED', 'EXPIRED')
    when 'ON_LOAN' then new.status in ('RETURNED', 'RETURNED_WITH_ISSUE')
    else false
  end;
  if not valid then
    raise exception using errcode = '23514', message = 'Invalid loan status transition';
  end if;

  if app.current_actor_id() is null then
    if new.status <> 'EXPIRED' then
      raise exception using errcode = '42501', message = 'Automation can only expire loans';
    end if;
    return new;
  end if;

  actor_role := app.current_actor_role();
  if new.status = 'EXPIRED' then
    raise exception using errcode = '42501', message = 'Only automation can expire loans';
  elsif actor_role = 'REPORTER' and not (
    new.requester_id = app.current_actor_id() and new.status = 'CANCELLED'
  ) then
    raise exception using errcode = '42501', message = 'Reporter cannot perform loan transition';
  elsif actor_role = 'ADMIN' and new.status not in ('APPROVED', 'REJECTED', 'CANCELLED', 'ON_LOAN', 'RETURNED', 'RETURNED_WITH_ISSUE') then
    raise exception using errcode = '42501', message = 'Admin cannot perform loan transition';
  elsif actor_role is null or actor_role not in ('REPORTER', 'ADMIN') then
    raise exception using errcode = '42501', message = 'Actor role cannot change loan status';
  end if;
  return new;
end
$$;

-- Abandoned uploads (an intent never completed, or a validated photo never
-- attached to a ticket) counted against the storage quota forever, and the
-- manual cleanup kept selecting rows it had already cleaned. Record when the
-- object left Storage so cleanup moves past it.
alter table app.attachments add column storage_removed_at timestamptz;
create index attachments_cleanup_idx on app.attachments (created_at)
  where storage_removed_at is null and status <> 'LINKED';

create index notifications_read_retention_idx on app.notifications (read_at) where is_read;
create index push_deliveries_finished_idx on app.push_deliveries (created_at)
  where status in ('DELIVERED', 'FAILED');

commit;
