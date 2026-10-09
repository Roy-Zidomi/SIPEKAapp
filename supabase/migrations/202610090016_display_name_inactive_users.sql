begin;

-- display_name() returned NULL for deactivated accounts, so lists and
-- histories rendered "null" for past requesters and actors. Records created
-- by a deactivated account still need to say who made them.
create or replace function app.display_name(target_user uuid) returns text
language sql stable security definer
set search_path = pg_catalog, app
as $$
  select case when u.is_active then u.display_name else u.display_name || ' (nonaktif)' end
  from app.users u
  where u.id = target_user
$$;

commit;
