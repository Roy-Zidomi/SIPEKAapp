begin;

alter table app.users
  add column if not exists avatar_path varchar(500);

alter table app.users
  drop constraint if exists users_avatar_path_check;

alter table app.users
  add constraint users_avatar_path_check check (
    avatar_path is null
    or (
      char_length(avatar_path) between 38 and 500
      and avatar_path like id::text || '/%'
      and avatar_path !~ '(^|/)\.\.(/|$)'
    )
  );

create or replace function app.update_own_profile(
  p_display_name text,
  p_avatar_path text
)
returns table (
  user_id uuid,
  display_name varchar(120),
  email varchar(254),
  role text,
  avatar_path varchar(500),
  is_active boolean,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := app.current_actor_id();
begin
  if actor_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  p_display_name := regexp_replace(btrim(coalesce(p_display_name, '')), '\s+', ' ', 'g');
  if char_length(p_display_name) < 2 or char_length(p_display_name) > 120 then
    raise exception using errcode = '23514', message = 'Invalid profile display name';
  end if;

  if p_avatar_path is not null and (
    char_length(p_avatar_path) > 500
    or p_avatar_path not like actor_id::text || '/%'
    or p_avatar_path ~ '(^|/)\.\.(/|$)'
  ) then
    raise exception using errcode = '23514', message = 'Invalid profile avatar path';
  end if;

  update app.users as profile
  set display_name = p_display_name,
      avatar_path = p_avatar_path
  where profile.id = actor_id and profile.is_active;

  if not found then
    raise exception using errcode = '42501', message = 'Active profile not found';
  end if;

  return query
  select profile.id, profile.display_name, profile.email, account_role.code::text,
    profile.avatar_path, profile.is_active, profile.created_at, profile.updated_at
  from app.users as profile
  join app.roles as account_role on account_role.id = profile.role_id
  where profile.id = actor_id;
end
$$;

revoke all on function app.update_own_profile(text, text) from public, anon, authenticated;
grant execute on function app.update_own_profile(text, text) to fixflow_runtime;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-avatars',
  'profile-avatars',
  false,
  1000000,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

commit;
