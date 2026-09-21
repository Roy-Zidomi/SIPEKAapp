# Traceability

Pemetaan implementasi dan test yang otoritatif berada di [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md), bagian H dan I.

Status saat ini: seluruh modul MVP utama sudah ditulis. Production build, unit/contract test, migration reset, database integration, konkurensi assignment, RLS inti, E2E publik desktop/mobile, dan workflow terautentikasi sampai `CLOSED` telah lulus secara lokal.

| Requirement group | Implementation | Evidence | Status |
| --- | --- | --- | --- |
| FR-001-003 | Auth SSR, password awal, admin users, master allowlist, settings | Authenticated E2E: create role, login, wajib ganti password, master technician | Implemented; local E2E passed |
| FR-004-006, FR-015-018 | Create/list/detail, information, triage, comments, timeline, audit | Unit/contract + RLS integration + create/triage/detail E2E | Implemented; selected flows passed |
| FR-007-014 | Assignment, transitions, work logs, resolution, verification, cancel | State-machine tests + 5 DB integration tests + workflow E2E sampai `CLOSED` | Implemented; primary internal flow passed |
| FR-017 | Private signed upload/access, decode, quota, cleanup | Input/contract tests + build; Storage provider integration belum dijalankan | Implemented; provider test pending |
| NFR deployment | Exact lockfile, CI, CSP/security headers, Vercel/Supabase runbook | `npm run verify`, local Supabase reset/lint, local E2E | Locally deploy-ready; cloud smoke pending |
| NFR recovery/performance/accessibility | Runbook, pagination/indexes, responsive states | Public responsive E2E dan static checks; restore/load/screen-reader test belum dijalankan | Implemented foundation; operational tests pending |

Hasil rinci: [test-reports/2026-09-22-local.md](./test-reports/2026-09-22-local.md).
