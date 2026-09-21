# ADR 0001: Baseline MVP FixFlow Campus

Status: accepted for local implementation  
Date: 21 September 2026

## Decision

Implement F-001 through F-011 and FR-001 through FR-018 as the MVP. F-012 through F-015 remain Version 1 backlog and must not become hidden dependencies of the MVP.

The architecture is a Next.js modular monolith with Route Handlers, PostgreSQL on Supabase, Supabase Auth, and private Supabase Storage. The initial deployment target is a personal non-commercial demonstration that remains within Vercel Hobby and Supabase Free limits.

## Constraints

- Four account roles only: REPORTER, COORDINATOR, TECHNICIAN, ADMIN.
- Vendor personnel do not require accounts.
- One active primary assignment per ticket.
- RESOLVED does not mean CLOSED.
- Security, audit, transaction integrity, private files, and tests are MVP requirements.
- No public deployment or production database mutation is authorized by this decision.

## Deferred decisions

Pilot unit, real user activation, institutional hosting, retention, official emergency contact, SLA policy, and separation of vendor recorder/verifier remain open for an institutional pilot.
