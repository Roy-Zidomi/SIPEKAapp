begin;

-- Both triggers re-validated master data on every UPDATE, so deactivating a
-- ticket category, service domain or bookable resource (or moving a category
-- to another domain, or tightening a resource policy) froze every open ticket
-- and booking that referenced it: they could no longer be worked on, closed or
-- even cancelled. References are now validated when a row is created, when the
-- reference itself changes and, for bookings, when an Admin approves.

create or replace function app.validate_ticket() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare
  category_domain uuid;
  category_requires_location boolean;
  domain_code text;
  domain_changed boolean := tg_op = 'INSERT' or new.service_domain_id is distinct from old.service_domain_id;
  category_changed boolean := tg_op = 'INSERT' or new.category_id is distinct from old.category_id;
  room_changed boolean := tg_op = 'INSERT' or new.room_id is distinct from old.room_id;
begin
  select code into domain_code
  from app.service_domains
  where id = new.service_domain_id and (is_active or not domain_changed);

  if domain_code is null then
    raise exception using errcode = '23514', message = 'Ticket service domain is inactive or invalid';
  end if;

  if new.category_id is not null then
    select service_domain_id, requires_location
      into category_domain, category_requires_location
    from app.ticket_categories
    where id = new.category_id and (is_active or not category_changed);

    if (category_changed or domain_changed) and category_domain is distinct from new.service_domain_id then
      raise exception using errcode = '23514', message = 'Ticket category does not belong to service domain';
    end if;
  elsif domain_code <> 'FACILITY' then
    raise exception using errcode = '23514', message = 'Helpdesk ticket requires a category';
  end if;

  if (category_changed or domain_changed or room_changed)
    and (coalesce(category_requires_location, domain_code = 'FACILITY')) and new.room_id is null then
    raise exception using errcode = '23514', message = 'Ticket category requires a room';
  end if;

  if new.facility_id is not null and (
    new.room_id is null or not exists (
      select 1 from app.facilities facility
      where facility.id = new.facility_id and facility.room_id = new.room_id
    )
  ) then
    raise exception using errcode = '23514', message = 'Facility does not belong to ticket room';
  end if;

  if new.related_ticket_id is not null and not exists (
    select 1 from app.tickets ticket
    where ticket.id = new.related_ticket_id and ticket.reporter_id = new.reporter_id
  ) then
    raise exception using errcode = '23514', message = 'Related ticket must belong to the same reporter';
  end if;
  return new;
end
$$;

create or replace function app.validate_booking() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare
  resource_row app.bookable_resources%rowtype;
  duration_minutes numeric;
begin
  -- Check-in, completion, cancellation and no-show only record what happened
  -- to an already accepted booking; they must not depend on today's policy.
  if tg_op = 'UPDATE'
    and new.resource_id = old.resource_id
    and new.starts_at = old.starts_at
    and new.ends_at = old.ends_at
    and new.participant_count = old.participant_count
    and not (new.status = 'APPROVED' and old.status is distinct from 'APPROVED') then
    return new;
  end if;

  select * into resource_row from app.bookable_resources resource where resource.id = new.resource_id;
  if resource_row.id is null or not resource_row.is_active then
    raise exception using errcode = '23514', message = 'Bookable resource is inactive or missing';
  end if;
  duration_minutes := extract(epoch from (new.ends_at - new.starts_at)) / 60;
  if duration_minutes < resource_row.min_duration_minutes or duration_minutes > resource_row.max_duration_minutes then
    raise exception using errcode = '23514', message = 'Booking duration is outside resource policy';
  end if;
  if new.participant_count > resource_row.capacity then
    raise exception using errcode = '23514', message = 'Participant count exceeds resource capacity';
  end if;
  if new.status in ('APPROVED', 'CHECKED_IN') and exists (
    select 1 from app.resource_blackouts blackout
    where blackout.resource_id = new.resource_id
      and tstzrange(blackout.starts_at, blackout.ends_at, '[)') && tstzrange(new.starts_at, new.ends_at, '[)')
  ) then
    raise exception using errcode = '23514', message = 'Booking overlaps a resource blackout';
  end if;
  if new.status in ('APPROVED', 'CHECKED_IN') and not exists (
    select 1
    from app.resource_availability_rules rule
    where rule.resource_id = new.resource_id
      and rule.is_active
      and rule.day_of_week = extract(dow from new.starts_at at time zone coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta'))::integer
      and (new.starts_at at time zone coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta'))::date
        = (new.ends_at at time zone coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta'))::date
      and (new.starts_at at time zone coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta'))::time >= rule.opens_at
      and (new.ends_at at time zone coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta'))::time <= rule.closes_at
  ) then
    raise exception using errcode = '23514', message = 'Booking is outside resource operating hours';
  end if;
  return new;
end
$$;

commit;
