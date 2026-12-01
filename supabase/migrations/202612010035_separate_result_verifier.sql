-- Optional four-eyes rule for results a coordinator records. Vendors have no
-- account, so a coordinator records their work and could then verify it too.
-- When the Admin turns this on, the coordinator who recorded a result may not
-- verify it; another coordinator must. Off by default, because a campus with a
-- single coordinator could otherwise never close vendor work.

alter table app.service_settings
  add column separate_result_verifier boolean not null default false;

comment on column app.service_settings.separate_result_verifier is
  'When true, the person who recorded a resolution cannot verify it.';

create or replace function app.validate_verification() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare resolution_status text;
declare resolution_recorder uuid;
declare verifier_role text;
begin
  select r.status, r.recorded_by into resolution_status, resolution_recorder
    from app.resolutions r where r.id = new.resolution_id for update;
  if resolution_status is distinct from 'PENDING' then
    raise exception using errcode = '23514', message = 'Only pending resolution can be verified';
  end if;
  select role.code into verifier_role
    from app.users u join app.roles role on role.id = u.role_id
    where u.id = new.verified_by and u.is_active;
  if verifier_role is distinct from 'COORDINATOR' then
    raise exception using errcode = '42501', message = 'Only an active coordinator can verify';
  end if;
  if resolution_recorder = new.verified_by and exists (
    select 1 from app.service_settings s where s.id = 1 and s.separate_result_verifier
  ) then
    raise exception using errcode = '42501', message = 'The person who recorded this result cannot verify it';
  end if;
  return new;
end
$$;
