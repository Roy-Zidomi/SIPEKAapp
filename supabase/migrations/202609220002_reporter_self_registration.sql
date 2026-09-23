begin;

create or replace function app.create_self_service_reporter()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  reporter_role_id smallint;
  reporter_name text;
begin
  if coalesce(new.raw_user_meta_data ->> 'registration_source', '') <> 'SELF_SERVICE_REPORTER' then
    return new;
  end if;

  reporter_name := btrim(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  if char_length(reporter_name) < 2 or char_length(reporter_name) > 120 then
    raise exception using errcode = '23514', message = 'Invalid self-service reporter display name';
  end if;

  if new.email is null or char_length(new.email) > 254 then
    raise exception using errcode = '23514', message = 'Invalid self-service reporter email';
  end if;

  select id into reporter_role_id
  from app.roles
  where code = 'REPORTER';

  if reporter_role_id is null then
    raise exception using errcode = '23514', message = 'REPORTER role is not configured';
  end if;

  insert into app.users (id, role_id, display_name, email, is_active, must_change_password)
  values (new.id, reporter_role_id, reporter_name, lower(new.email), true, false);

  return new;
end
$$;

drop trigger if exists auth_user_create_self_service_reporter on auth.users;
create trigger auth_user_create_self_service_reporter
  after insert on auth.users
  for each row
  execute function app.create_self_service_reporter();

revoke all on function app.create_self_service_reporter() from public, anon, authenticated;

commit;
