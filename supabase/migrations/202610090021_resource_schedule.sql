begin;

-- Requesters could only test one time range at a time and could not see which
-- slots were taken. Booking rows stay private to their requester and Admin, so
-- the week view reads busy ranges through this function, which returns only
-- times (and the Admin's blackout reason), never who booked or why.
create function app.resource_schedule(p_resource_id uuid, p_from timestamptz, p_to timestamptz)
returns table (kind text, starts_at timestamptz, ends_at timestamptz, is_mine boolean, note text)
language plpgsql
stable
security definer
set search_path = pg_catalog, app
as $$
begin
  if app.current_actor_role() is null then
    raise exception using errcode = '42501', message = 'Schedule requires an active actor';
  end if;
  if p_to <= p_from or p_to - p_from > interval '31 days' then
    raise exception using errcode = '22023', message = 'Schedule range must be between 0 and 31 days';
  end if;
  if not exists (
    select 1 from app.bookable_resources resource
    where resource.id = p_resource_id and (resource.is_active or app.current_actor_role() = 'ADMIN')
  ) then
    return;
  end if;

  return query
  select case when booking.status = 'PENDING_APPROVAL' then 'PENDING' else 'BOOKED' end,
    booking.starts_at, booking.ends_at, booking.requester_id = app.current_actor_id(), null::text
  from app.bookings booking
  where booking.resource_id = p_resource_id
    and booking.status in ('PENDING_APPROVAL', 'APPROVED', 'CHECKED_IN')
    and tstzrange(booking.starts_at, booking.ends_at, '[)') && tstzrange(p_from, p_to, '[)')
  union all
  select 'BLACKOUT', blackout.starts_at, blackout.ends_at, false, blackout.reason
  from app.resource_blackouts blackout
  where blackout.resource_id = p_resource_id
    and tstzrange(blackout.starts_at, blackout.ends_at, '[)') && tstzrange(p_from, p_to, '[)')
  order by 2, 3;
end
$$;

revoke all on function app.resource_schedule(uuid, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function app.resource_schedule(uuid, timestamptz, timestamptz) to fixflow_runtime;

commit;
