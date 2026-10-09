begin;

-- New ticket numbers carry the product name instead of the working title
-- FixFlow ("FF-"). Numbers already issued keep their prefix: people quote them
-- and they appear in notifications and history. The year now follows campus
-- time, so a report filed just after midnight WIB on 1 January is numbered in
-- the new year (current_date followed the database's UTC clock).
create function app.next_ticket_number() returns text
language sql
volatile
security definer
set search_path = pg_catalog, app
as $$
  select 'SIPEKA-'
    || to_char(clock_timestamp() at time zone coalesce((select timezone from app.service_settings where id = 1), 'Asia/Jakarta'), 'YYYY')
    || '-' || lpad(nextval('app.ticket_number_sequence')::text, 6, '0')
$$;

revoke all on function app.next_ticket_number() from public, anon, authenticated;
grant execute on function app.next_ticket_number() to fixflow_runtime;

alter table app.tickets alter column ticket_number set default app.next_ticket_number();

commit;
