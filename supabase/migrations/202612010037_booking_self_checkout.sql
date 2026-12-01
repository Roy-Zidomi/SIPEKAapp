-- The requester checks out of a room they checked in to: once done, they mark the
-- booking COMPLETED themselves, with a short condition report kept in the booking
-- history. Before this only an Admin (or the nightly job) could close a booking in
-- use. Same function as migration 019 with one more allowed reporter transition.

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
    or (new.requester_id = app.current_actor_id() and old.status = 'CHECKED_IN' and new.status = 'COMPLETED')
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
