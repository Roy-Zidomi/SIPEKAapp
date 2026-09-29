# Traceability

Pemetaan implementasi dan test yang otoritatif berada di [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md), bagian H dan I.

Status saat ini: seluruh modul MVP utama sudah ditulis. Production build, unit/contract test, migration reset, database integration, konkurensi assignment, RLS inti, E2E publik desktop/mobile, dan workflow terautentikasi sampai `CLOSED` telah lulus secara lokal.

| Requirement group | Implementation | Evidence | Status |
| --- | --- | --- | --- |
| FR-001-003 + keputusan registrasi pelapor | Auth SSR, registrasi langsung, OTP recovery, trigger role `REPORTER`, password awal role terkelola, admin users, master allowlist, settings | Schema tests, migration contract, live Auth/Mailpit smoke test, public E2E, authenticated workflow E2E | Implemented; direct registration and recovery OTP passed locally |
| FR-004-006, FR-015-018 | Create/list/detail, information, triage, comments, timeline, audit | Unit/contract + RLS integration + create/triage/detail E2E | Implemented; selected flows passed |
| FR-007-014 | Assignment, transitions, work logs, resolution, verification, cancel | State-machine tests + DB integration tests + workflow E2E sampai `CLOSED` | Implemented; primary internal flow passed |
| Scope teknisi + notifikasi penugasan | Relasi teknisi-gedung/kategori, filter referensi, constraint assignment, notification center dengan RLS penerima | Migration contract, input validation, 11 DB integration tests, dan authenticated workflow E2E | Implemented; mismatch ditolak dan penerima privat terverifikasi |
| FR-017 | Private signed upload/access, decode, quota, cleanup | Input/contract tests + build; Storage provider integration belum dijalankan | Implemented; provider test pending |
| Profil mandiri | Menu profil semua role, nama, password, avatar privat 1 MB, metadata akun, audit | Schema/contract test, DB integration function, build, dan local Storage smoke test | Implemented; cloud smoke pending |
| Ekspansi Campus Learning Services | PRD dan implementation plan kesiapan ruang, booking/peminjaman, serta helpdesk | Review dokumen `PRD_CAMPUS_LEARNING_SERVICES.md` dan `IMPLEMENTATION_PLAN_CAMPUS_LEARNING_SERVICES.md` | Draft; belum diimplementasikan dan menunggu persetujuan keputusan produk |
| NFR deployment | Exact lockfile, CI, CSP/security headers, Vercel/Supabase runbook | `npm run verify`, local Supabase reset/lint, local E2E | Locally deploy-ready; cloud smoke pending |
| NFR recovery/performance/accessibility | Runbook, pagination/indexes, responsive states | Public responsive E2E dan static checks; restore/load/screen-reader test belum dijalankan | Implemented foundation; operational tests pending |

Hasil rinci terbaru: [test-reports/2026-09-23-local.md](./test-reports/2026-09-23-local.md). Laporan [22 September](./test-reports/2026-09-22-local.md) merekam alur registrasi OTP lama yang telah digantikan keputusan 23 September.
