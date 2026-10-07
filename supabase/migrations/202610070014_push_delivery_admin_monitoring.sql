begin;

create policy push_deliveries_admin_read
  on app.push_deliveries
  for select
  to fixflow_runtime
  using (app.current_actor_role() = 'ADMIN');

grant select on app.push_deliveries to fixflow_runtime;

commit;
