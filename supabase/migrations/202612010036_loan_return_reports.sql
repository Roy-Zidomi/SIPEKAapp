-- The requester says they are done with borrowed equipment, with photos of it,
-- before handing it back. The Admin still receives the items and records each
-- asset's condition (app.loan_allocations), so stock and damage handling stay
-- with the Admin; this report is the requester's own account and evidence.
-- One report per loan, written once, and only while the loan is ON_LOAN.

create table app.loan_return_reports (
  id uuid primary key default extensions.gen_random_uuid(),
  loan_request_id uuid not null unique references app.loan_requests(id) on update restrict on delete restrict,
  reported_by uuid not null references app.users(id) on update restrict on delete restrict,
  notes text not null check (length(btrim(notes)) between 3 and 2000),
  reported_at timestamptz not null default clock_timestamp()
);

create function app.validate_loan_return_report() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
begin
  if not exists (
    select 1 from app.loan_requests loan
    where loan.id = new.loan_request_id and loan.status = 'ON_LOAN' and loan.requester_id = new.reported_by
  ) then
    raise exception using errcode = '23514', message = 'Only the requester of an active loan can report its return';
  end if;
  return new;
end
$$;
create trigger loan_return_reports_validate before insert on app.loan_return_reports
  for each row execute function app.validate_loan_return_report();
create trigger loan_return_reports_append_only before update or delete on app.loan_return_reports
  for each row execute function app.reject_mutation();

alter table app.loan_return_reports enable row level security;
-- Readable wherever the loan is: its requester and Admins (loans_owner_or_admin_read).
create policy loan_return_reports_read on app.loan_return_reports for select to fixflow_runtime
  using (exists (select 1 from app.loan_requests loan where loan.id = loan_request_id));
create policy loan_return_reports_requester_create on app.loan_return_reports for insert to fixflow_runtime
  with check (app.current_actor_role() = 'REPORTER' and reported_by = app.current_actor_id());
grant select, insert on app.loan_return_reports to fixflow_runtime;

alter table app.loan_events
  drop constraint loan_events_type_check,
  add constraint loan_events_type_check check (event_type in (
    'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'CHECKED_OUT', 'RETURN_REPORTED', 'RETURNED', 'EXPIRED'
  ));

-- Photos of the returned equipment hang off the report, not a ticket.
alter table app.attachments
  add column loan_return_report_id uuid references app.loan_return_reports(id) on update restrict on delete restrict,
  drop constraint attachments_purpose_check,
  add constraint attachments_purpose_check check (purpose in ('REPORT', 'WORK_LOG', 'RESOLUTION', 'LOAN_RETURN')),
  drop constraint attachments_lifecycle_check,
  add constraint attachments_lifecycle_check check (
    (status = 'PENDING' and validated_at is null and linked_at is null and failure_reason is null)
    or (status = 'VALIDATED' and validated_at is not null and linked_at is null and failure_reason is null)
    or (status = 'LINKED' and validated_at is not null and linked_at is not null
      and (ticket_id is not null or loan_return_report_id is not null) and failure_reason is null)
    or (status in ('REJECTED', 'EXPIRED') and linked_at is null and length(btrim(failure_reason)) > 0)
  ),
  drop constraint attachments_parent_shape_check,
  add constraint attachments_parent_shape_check check (
    (status <> 'LINKED' and ticket_id is null and work_log_id is null and resolution_id is null and loan_return_report_id is null)
    or (status = 'LINKED' and purpose = 'REPORT' and ticket_id is not null and work_log_id is null and resolution_id is null and loan_return_report_id is null)
    or (status = 'LINKED' and purpose = 'WORK_LOG' and ticket_id is not null and work_log_id is not null and resolution_id is null and loan_return_report_id is null)
    or (status = 'LINKED' and purpose = 'RESOLUTION' and ticket_id is not null and work_log_id is null and resolution_id is not null and loan_return_report_id is null)
    or (status = 'LINKED' and purpose = 'LOAN_RETURN' and loan_return_report_id is not null and ticket_id is null and work_log_id is null and resolution_id is null)
  );
create index attachments_loan_return_idx on app.attachments (loan_return_report_id, created_at) where status = 'LINKED';

create or replace function app.validate_attachment_parent() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, app
as $$
declare parent_ticket uuid;
begin
  if new.status <> 'LINKED' then return new; end if;
  if new.purpose = 'LOAN_RETURN' then
    -- Only the person who wrote the report attaches its photos.
    if not exists (
      select 1 from app.loan_return_reports report
      where report.id = new.loan_return_report_id and report.reported_by = new.uploaded_by
    ) then
      raise exception using errcode = '23514', message = 'Attachment parent does not belong to the uploader';
    end if;
    return new;
  end if;
  if new.purpose = 'WORK_LOG' then
    select a.ticket_id into parent_ticket
      from app.work_logs w join app.ticket_assignments a on a.id = w.assignment_id
      where w.id = new.work_log_id;
  elsif new.purpose = 'RESOLUTION' then
    select r.ticket_id into parent_ticket from app.resolutions r where r.id = new.resolution_id;
  else
    parent_ticket := new.ticket_id;
  end if;
  if parent_ticket is distinct from new.ticket_id then
    raise exception using errcode = '23514', message = 'Attachment parent does not belong to ticket';
  end if;
  return new;
end
$$;

-- Admins see the photos of reports on loans they can read; the uploader already
-- sees their own through attachments_read_authorized.
create policy attachments_loan_return_read on app.attachments for select to fixflow_runtime using (
  loan_return_report_id is not null
  and exists (select 1 from app.loan_return_reports report where report.id = loan_return_report_id)
);
