begin;

-- A damaged return moves the asset to MAINTENANCE and opens one repair ticket,
-- but nothing linked the ticket back to the asset, so the Admin could not see
-- whether the repair was done before returning the asset to service. New issue
-- tickets record the asset; existing ones are matched by the ticket title the
-- return flow has always generated.
alter table app.loan_issue_tickets
  add column asset_id uuid references app.equipment_assets(id) on update restrict on delete restrict;
create index loan_issue_tickets_asset_idx on app.loan_issue_tickets (asset_id, created_at desc)
  where asset_id is not null;

alter table app.loan_issue_tickets disable trigger loan_issue_tickets_append_only;
update app.loan_issue_tickets issue
set asset_id = allocation.asset_id
from app.loan_events event_row, app.loan_allocations allocation, app.equipment_assets asset, app.tickets ticket
where event_row.id = issue.loan_event_id
  and allocation.loan_request_id = event_row.loan_request_id
  and asset.id = allocation.asset_id
  and ticket.id = issue.ticket_id
  and ticket.title = 'Kerusakan alat pinjaman ' || asset.asset_code
  and issue.asset_id is null;
alter table app.loan_issue_tickets enable trigger loan_issue_tickets_append_only;

-- Retiring an equipment type re-ran the category check and failed once its
-- damage category had been deactivated. Check only what the row changes.
create or replace function app.validate_equipment_type() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if tg_op = 'UPDATE' and new.ticket_category_id = old.ticket_category_id then
    return new;
  end if;
  if not exists (
    select 1 from app.ticket_categories category
    join app.service_domains domain on domain.id = category.service_domain_id
    where category.id = new.ticket_category_id and category.is_active and domain.code = 'FACILITY'
  ) then
    raise exception using errcode = '23514', message = 'Equipment type requires an active facility ticket category';
  end if;
  return new;
end
$$;

commit;
