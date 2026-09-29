begin;

create or replace function app.sync_internal_technician_profile()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare
  account_role text;
begin
  select role.code into account_role
  from app.roles as role
  where role.id = new.role_id;

  if account_role = 'TECHNICIAN' then
    insert into app.technicians (name, type, user_id, is_active)
    values (new.display_name, 'INTERNAL', new.id, new.is_active)
    on conflict (user_id) do update
      set name = excluded.name,
          is_active = excluded.is_active;
  else
    update app.technicians
    set is_active = false
    where user_id = new.id
      and type = 'INTERNAL'
      and is_active;
  end if;

  return new;
end
$$;

drop trigger if exists users_sync_internal_technician on app.users;
create trigger users_sync_internal_technician
  after insert or update of role_id, display_name, is_active on app.users
  for each row
  execute function app.sync_internal_technician_profile();

revoke all on function app.sync_internal_technician_profile() from public, anon, authenticated;

insert into app.technicians (name, type, user_id, is_active)
select account.display_name, 'INTERNAL', account.id, account.is_active
from app.users as account
join app.roles as role on role.id = account.role_id
where role.code = 'TECHNICIAN'
  and not exists (
    select 1
    from app.technicians as technician
    where technician.user_id = account.id
  );

commit;
