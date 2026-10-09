# Traceability

Pemetaan implementasi dan test yang otoritatif berada di [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md), bagian H dan I.

Status saat ini: modul MVP utama dan ekspansi Campus Learning Services sudah ditulis. Baseline migration `006-012` dan public E2E lulus pada 30 September 2026. Pada 7 Oktober 2026, migration `013-014`, DB lint, 16 database/Auth integration tests, 59 unit/contract tests, HTTP smoke job baseline, dan production build lulus untuk fitur loan reminder serta monitoring. Clean database reset tidak dijalankan karena bersifat destruktif; authenticated browser E2E khusus fitur ekspansi masih perlu ditambahkan.

| Requirement group | Implementation | Evidence | Status |
| --- | --- | --- | --- |
| FR-001-003 + keputusan registrasi pelapor | Auth SSR, registrasi langsung, OTP recovery, trigger role `REPORTER`, password awal role terkelola, admin users, master allowlist, settings | Schema tests, migration contract, live Auth/Mailpit smoke test, public E2E, authenticated workflow E2E | Implemented; direct registration and recovery OTP passed locally |
| FR-004-006, FR-015-018 | Create/list/detail, information, triage, comments, timeline, audit | Unit/contract + RLS integration + create/triage/detail E2E | Implemented; selected flows passed |
| FR-007-014 | Assignment, transitions, work logs, resolution, verification, cancel | State-machine tests + DB integration tests + workflow E2E sampai `CLOSED` | Implemented; primary internal flow passed |
| Scope teknisi + notifikasi | Relasi teknisi-gedung/kategori, filter referensi, inbox privat, Web Push subscription/outbox/retry, dan matriks stakeholder | Migration contract, input validation, unit tests, production build; live Web Push smoke pending VAPID/HTTPS | Implemented; hanya penerima relevan yang dituju |
| FR-017 | Private signed upload/access, decode, quota, cleanup | Input/contract tests + build; Storage provider integration belum dijalankan | Implemented; provider test pending |
| Profil mandiri | Menu profil semua role, nama, password, avatar privat 1 MB, metadata akun, audit | Schema/contract test, DB integration function, build, dan local Storage smoke test | Implemented; cloud smoke pending |
| Kesiapan ruang | Checklist terversi, ringkasan masa berlaku, temuan kritis menjadi ticket | Domain + migration contract tests, forward migration, DB lint, production build | Implemented; authenticated feature E2E pending |
| Booking ruang/lab | Katalog, availability, approval, exclusion constraint, check-in, completion/no-show | Domain/contract + live exclusion-conflict integration test | Implemented; workflow E2E pending |
| Peminjaman alat | Jenis/aset serial, approval/allocation, checkout/return, issue-to-ticket, status tenggat turunan, filter, dan kartu prioritas Admin | Domain/contract + live allocation-conflict dan deadline-filter integration test | Implemented; damaged-return E2E pending |
| Pengingat jatuh tempo pinjaman | Deadline derived dari `ON_LOAN` + `due_at`, job Bearer-protected, inbox/outbox push, event-key dedupe, reminder 48 jam, overdue untuk peminjam + Admin, audit job, serta monitoring outbox khusus Admin | Policy unit tests + live DB integration untuk recipient, RLS, push queue, dedupe, dan isolasi monitoring | Implemented; cloud Cron/VAPID smoke pending |
| Helpdesk pembelajaran/teknologi | Kategori lokasi bersyarat, antrean terpisah, reuse ticket/assignment/verification | Schema + live location-policy/RLS/push-outbox integration test | Implemented; authenticated workflow E2E pending |
| NFR deployment | Exact lockfile, CI, CSP/security headers, Vercel/Supabase runbook | `npm run verify`, local Supabase reset/lint, local E2E | Locally deploy-ready; cloud smoke pending |
| NFR recovery/performance/accessibility | Runbook, pagination/indexes, responsive states | Public responsive E2E dan static checks; restore/load/screen-reader test belum dijalankan | Implemented foundation; operational tests pending |

Hasil rinci terbaru: [test-reports/2026-10-09-quality-hardening.md](./test-reports/2026-10-09-quality-hardening.md) (perbaikan kualitas tahap 2) dan [test-reports/2026-10-09-stabilization.md](./test-reports/2026-10-09-stabilization.md) (build database dari nol, perbaikan RLS booking/peminjaman/kesiapan, dan navigasi mobile). Laporan [7 Oktober](./test-reports/2026-10-07-loan-reminders.md) mencatat fitur pengingat pinjaman. Laporan [30 September](./test-reports/2026-09-30-learning-services.md) mencatat baseline ekspansi layanan dan laporan [23 September](./test-reports/2026-09-23-local.md) mencatat baseline sebelumnya.
