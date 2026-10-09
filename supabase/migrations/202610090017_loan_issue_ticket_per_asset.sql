begin;

-- A return can include several damaged assets with different categories and
-- home rooms, each needing its own follow-up ticket for the matching
-- technician scope. One return event may now link to many tickets; a ticket
-- still belongs to exactly one return (ticket_id stays unique).
alter table app.loan_issue_tickets drop constraint loan_issue_tickets_pkey;
alter table app.loan_issue_tickets add primary key (loan_event_id, ticket_id);

commit;
