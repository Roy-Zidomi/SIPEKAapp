# Project Decisions

| Date | Decision | Source | Status |
| --- | --- | --- | --- |
| 2026-09-21 | `SKILL.md` replaces `design.md` as the third project reference. | Explicit user correction | Accepted |
| 2026-09-21 | Implement the PRD MVP before Version 1 features. | PRD sections 7 and 24 | Accepted |
| 2026-09-21 | Use npm with an exact lockfile and Node 24 for the initial toolchain. | Host audit and dependency compatibility | Accepted |
| 2026-09-21 | Prepare, but do not execute, public deployment. | User request and deployment safety boundary | Accepted |
| 2026-09-21 | Use fictional seed data until pilot governance is approved. | PRD section 11 and Open Questions | Accepted |
| 2026-09-22 | Use Vercel + Supabase as the documented Rp0 demo target; no public deployment is executed. | User request and current provider documentation | Accepted |
| 2026-09-22 | Keep operational domain in a private PostgreSQL schema with an actor-scoped runtime role and RLS. | PRD security requirements | Accepted |
| 2026-09-22 | Allow public self-registration only for `REPORTER`; provision the role server-side and verify email with Supabase OTP. | Explicit user request | Superseded on 2026-09-23 |
| 2026-09-22 | Use the local Supabase inbox for free development OTP and a free-tier custom SMTP provider for hosted pilots. | Explicit user request and Supabase Auth constraints | Accepted |
| 2026-09-23 | Register `REPORTER` accounts directly without OTP; reserve email OTP for forgot-password recovery. | Explicit user request | Accepted |
| 2026-09-23 | Provide a self-service profile page for every account role with private avatars, display-name updates, password changes, and read-only account metadata. | Explicit user request | Accepted |
| 2026-09-28 | Scope each internal technician account to one or more buildings and ticket categories; coordinators may only assign matching technicians, and only the selected technician receives an in-app assignment notification. Initial buildings are TULT, GKU, A, B, C, D, and E. | Explicit user request | Accepted |
| 2026-09-29 | Campus Learning Services tetap memakai empat role. `REPORTER` mengajukan booking/loan/helpdesk; `ADMIN` memproses booking dan peminjaman; `COORDINATOR` melakukan triage, assignment, dan verifikasi laporan/helpdesk; `TECHNICIAN` hanya menangani assignment terpilih. | Explicit user clarification | Accepted |
| 2026-09-29 | Approve CLS decisions 01-07: reuse four roles and ticket workflow, keep readiness/booking/loan as bounded contexts, require manual booking approval, track loans per asset, defer institutional integrations/recurrence, and expose only busy/free availability. | User instruction to proceed | Accepted |
| 2026-09-29 | Use configurable demo defaults for MVP: 30-240 minute bookings, 60 minute lead time, 120 minute cancellation cutoff, check-in from 30 minutes before through 15 minutes after, readiness valid for 8 hours, and automatic tickets for critical readiness failures. | Implementation baseline required to proceed without institutional policy | Accepted for demo; configurable before pilot |
| 2026-09-30 | Deliver notifications through a recipient-scoped inbox plus optional browser Web Push. Domain transactions create inbox/outbox rows atomically; push delivery occurs after commit, retries transient failures, and never blocks the business action. | Explicit user request | Accepted |
| 2026-09-30 | Notify only relevant stakeholders, not every account: new ticket/helpdesk to coordinators, assignment to the selected technician, operational progress to requester/coordinator, and booking/loan events between requester and Admin. | Explicit user intent and least-privilege principle | Accepted |
| 2026-10-07 | Derive loan deadlines from `ON_LOAN` + `due_at`; send one due-soon reminder within 48 hours to the requester and one overdue alert to the requester plus active Admins. Run an idempotent Bearer-protected daily job so the Rp0 Vercel target remains usable. | Explicit user request for free approaching/overdue loan notifications and current Vercel Hobby Cron limits | Accepted |
| 2026-10-07 | Surface deadline urgency as a derived UI state and record safe reminder-job counters in the existing append-only audit log. Allow only Admin to read push-delivery aggregates; keep inbox authoritative when Web Push is unavailable. | User approval of the recommended loan action center and operational monitoring | Accepted |
| 2026-10-09 | Reference data required by migrations (facility ticket categories) is created by migrations, not `seed.sql`, because `supabase db push` never runs the seed. CI builds the database from an empty volume and runs the integration suite through the runtime role on every push. | Fresh-build failure reproduced during stabilisation | Accepted |
