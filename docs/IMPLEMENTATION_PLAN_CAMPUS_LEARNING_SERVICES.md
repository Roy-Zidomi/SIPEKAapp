# Implementation Plan — SIPEKA Campus Learning Services

Versi 1.0 (Baseline Implementasi) | 29 September 2026

**PRD acuan:** [PRD Campus Learning Services](./PRD_CAMPUS_LEARNING_SERVICES.md)  
**Baseline teknis:** [Implementation Plan FixFlow Campus](./IMPLEMENTATION_PLAN.md)  
**Status:** MVP diimplementasikan pada 30 September 2026. Forward migration, DB lint, integration test, unit/contract test, build, dan public responsive E2E lulus; clean reset serta authenticated E2E khusus fitur ekspansi belum dijalankan.

## A. Objective and Delivery Principle

Plan ini menambahkan:

1. kesiapan ruang perkuliahan;
2. booking ruang/laboratorium dan peminjaman alat;
3. helpdesk pembelajaran dan teknologi.

Pengembangan dilakukan incremental di atas aplikasi yang sudah berfungsi. Setiap release harus dapat diaktifkan sendiri, menjaga ticket fasilitas existing, dan menyediakan migration serta test backward compatibility.

Prinsip utama:

- **modular monolith:** satu deployment, batas domain jelas;
- **database-enforced integrity:** konflik waktu, assignment, dan alokasi tidak hanya divalidasi UI;
- **object-level authorization:** menu bukan pengaman;
- **reuse before duplicate:** identity, ticket workflow, attachment, notification, audit, HTTP guard, dan design system dipakai ulang;
- **no hidden integration dependency:** demo tetap berfungsi tanpa SIAKAD/LMS/SSO;
- **release gate:** fase berikutnya dimulai setelah acceptance fase sebelumnya lulus.

## B. Current-State Assessment

### B.1 Fondasi yang dipakai ulang

- Next.js App Router/Route Handlers dan React client components;
- Supabase Auth, PostgreSQL private schema `app`, private Storage;
- actor-scoped runtime role `fixflow_runtime` dan RLS;
- `tickets`, assignment, work log, resolution, verification, comment, attachment, history, activity log;
- technician account sync dan scope gedung/kategori;
- notification center dan recipient-only policy;
- CSRF, Origin guard, rate limit, idempotency, optimistic version, request ID;
- admin users/master data dan role-aware shell;
- Vitest, database integration test, Playwright, migration contract, build, dan DB lint.

### B.2 Gap terhadap PRD ekspansi

| Gap | Dampak |
| --- | --- |
| Ticket selalu membutuhkan room dan kategori facility-oriented | Helpdesk digital tanpa lokasi belum dapat dibuat. |
| Kategori belum mempunyai domain/routing policy | Assignment IT/learning tidak dapat dibedakan secara eksplisit. |
| `TECHNICIAN` masih dimaknai teknisi fasilitas di UI | Petugas IT/laboran membutuhkan label kontekstual tanpa role baru. |
| Tidak ada readiness snapshot/checklist | Kondisi ruang hanya terlihat sebagai ticket terpisah. |
| Tidak ada temporal resource allocation | Booking dan pinjaman tidak mempunyai conflict guard. |
| Notification hanya tipe assignment | Event booking/loan/requester belum tercakup. |
| Role tunggal belum membedakan mahasiswa/dosen/staf | Policy booking granular harus ditunda atau memakai aturan akun aktif. |

### B.3 Compatibility constraints

- Ticket lama harus mendapat domain `FACILITY` tanpa mengubah nomor/status/version.
- `room_id` ticket lama tetap tidak null; nullable hanya dibuka untuk domain yang mengizinkan.
- Trigger assignment existing harus tetap menolak mismatch fasilitas.
- Notification assignment existing tidak boleh berubah penerima.
- Migration `202609260004` dan `202609280005` menjadi prerequisite; nomor migration berikutnya tidak boleh menimpa file existing.
- Seed existing harus tetap idempotent dan data pengguna nyata tidak boleh dimasukkan.

## C. Decisions and Proposals

| ID | Decision | Alasan | Status |
| --- | --- | --- | --- |
| DEC-CLS01 | Gunakan role existing pada MVP; `TECHNICIAN` diperlakukan sebagai service agent secara konseptual. | Menghindari migrasi authorization besar sebelum kebutuhan persona resmi tersedia. | Accepted 2026-09-29 |
| DEC-CLS02 | Perluas mesin `tickets` untuk helpdesk melalui service domain dan location policy, bukan membuat workflow kasus kedua. | Menghindari duplikasi assignment, history, attachment, notification, dan resolution. | Accepted 2026-09-29 |
| DEC-CLS03 | Readiness dan booking/loan tetap menjadi bounded context dengan tabel sendiri. | Status dan invariant-nya berbeda dari ticket. | Accepted 2026-09-29 |
| DEC-CLS04 | Booking selalu manual approval pada release pertama. | Auto-approval memerlukan policy organisasi yang belum disetujui. | Accepted 2026-09-29 |
| DEC-CLS05 | Asset loan dilacak per unit/serial asset, bukan hanya quantity pool. | Memastikan accountability checkout/return dan condition history. | Accepted 2026-09-29 |
| DEC-CLS06 | Jadwal kuliah, SIAKAD, LMS, SSO, kalender eksternal, dan recurring booking ditunda. | API/data owner belum diketahui; core tetap dapat diuji tanpa dependensi itu. | Accepted 2026-09-29 |
| DEC-CLS07 | Requester tidak melihat identitas booking pengguna lain; availability hanya busy/free. | Data minimization. | Accepted 2026-09-29 |
| DEC-CLS08 | Admin menjadi pengelola operasional booking/loan; Coordinator tetap dispatcher laporan/readiness/helpdesk. | Mempertahankan empat role sesuai keputusan pengguna dengan batas akses per domain. | Accepted 2026-09-29 |

Keputusan berstatus Accepted telah dicatat pada `docs/decisions.md`. Keputusan Proposed baru dicatat sebagai accepted setelah pengguna menyetujuinya.

## D. Target Architecture

```mermaid
flowchart TB
  UI[Next.js role-aware workspace]
  API[Route Handlers + shared HTTP/security layer]
  ID[Identity & Access]
  TK[Ticket / Helpdesk]
  RD[Room Readiness]
  BK[Booking]
  LN[Equipment Loans]
  NT[Notifications]
  AU[Audit & Activity]
  DB[(PostgreSQL app schema + RLS)]
  ST[(Private Storage)]

  UI --> API
  API --> ID
  API --> TK
  API --> RD
  API --> BK
  API --> LN
  TK --> NT
  RD --> TK
  BK --> NT
  LN --> TK
  LN --> NT
  TK --> AU
  RD --> AU
  BK --> AU
  LN --> AU
  ID --> DB
  TK --> DB
  RD --> DB
  BK --> DB
  LN --> DB
  NT --> DB
  TK --> ST
  LN --> ST
```

### D.1 Module boundaries

```text
src/modules/
  service-catalog/
  readiness/
  bookings/
  loans/
  tickets/          # existing, diperluas domain-aware
  notifications/    # existing table/UI, diperluas event types
  admin/

src/components/
  readiness/
  bookings/
  loans/
  helpdesk/

src/app/app/
  readiness/
  bookings/
  loans/
  helpdesk/
  admin/services/
```

Aturan bisnis tidak ditempatkan langsung di page atau Route Handler. Route melakukan auth, parse, transaksi, idempotensi, lalu memanggil command/query module.

## E. Database and Migration Plan

Nama migration final mengikuti timestamp aktual saat fase dikerjakan. Nomor berikut adalah urutan logis.

### E.1 Migration 006 — Service catalog and ticket domains

Tambahan:

- `app.service_domains`;
- `ticket_categories.service_domain_id`;
- `ticket_categories.requires_location`;
- `ticket_categories.requires_building_scope`;
- `tickets.service_domain_id`;
- `tickets.origin_type` dengan default/backfill `USER`;
- index domain/status/submitted_at;
- seed FACILITY, IT_SUPPORT, LEARNING_SUPPORT dan kategori fiktif.

Perubahan constraint:

- backfill seluruh ticket existing ke FACILITY;
- ubah `tickets.room_id` nullable;
- tambah check/constraint trigger: location wajib sesuai category/domain;
- pertahankan `location_snapshot` non-null; kasus remote memakai snapshot eksplisit seperti `{ "kind": "REMOTE" }`;
- assignment internal selalu wajib category match; building match hanya bila category mewajibkan;
- insert policy normal tetap requester-owned; origin READINESS/LOAN hanya dapat dibuat coordinator/technician melalui command khusus dengan `reporter_id`/originator dari actor sesi;
- unique source relation mencegah readiness/loan membuat ticket ganda.

Migration test:

- existing ticket count/status/version/snapshot sama sebelum dan sesudah;
- facility ticket tanpa room ditolak;
- helpdesk category remote tanpa room diterima;
- assignment mismatch category/building ditolak sesuai policy;
- rollback migration pada fixture copy didokumentasikan bila perubahan destructive tidak reversible.

### E.2 Migration 007 — Notification event foundation

Perubahan:

- notification type allowlist diperluas untuk readiness, booking, loan, dan requester ticket events;
- `assignment_id` menjadi nullable untuk event non-assignment tanpa mengubah assignment notification existing;
- `event_key` unique per recipient agar retry tidak menggandakan notifikasi;
- resource reference menggunakan FK eksplisit bila entity sudah tersedia, atau event payload aman yang tidak menjadi sumber otorisasi;
- protection trigger memakai `is distinct from` untuk identitas nullable dan tetap hanya mengizinkan perubahan read state;
- setiap migration domain menambahkan insert policy yang membuktikan hubungan actor, resource, dan recipient; client tidak boleh memilih recipient arbitrer;
- service notification terpusat tetap menulis di dalam transaksi command utama.

Worker reminder belum diaktifkan. Kolom `deliver_after`/outbox hanya ditambahkan kemudian bila strategi scheduler telah disetujui.

### E.3 Migration 008 — Readiness

Tables:

- `readiness_templates`;
- `readiness_template_items`;
- `room_readiness_checks`;
- `room_readiness_results`;
- `readiness_issue_tickets` dengan FK/unique ke result dan ticket.

Constraints/triggers:

- template version immutable setelah dipakai;
- item criticality dan result value allowlist;
- satu result per template item per check;
- check final hanya bila seluruh item wajib terisi;
- status final dihitung server/DB, bukan payload;
- `valid_until > checked_at`;
- source-to-ticket unique untuk issue critical;
- deferred validation memastikan ticket ber-origin READINESS mempunyai link result yang sah saat commit;
- protection trigger mencegah update hasil final tanpa correction event.

RLS:

- semua akun aktif membaca status ringkas;
- detail internal hanya coordinator dan authorized performer;
- insert/finalize hanya coordinator/technician yang scope gedungnya cocok;
- admin mengelola template tetapi tidak mengisi check secara otomatis.

### E.4 Migration 009 — Bookable resources and bookings

Tables:

- `bookable_resources`;
- `resource_features`;
- `bookable_resource_features`;
- `resource_availability_rules`;
- `resource_blackouts`;
- `bookings`;
- `booking_histories`.

Recommended integrity:

- `btree_gist` extension bila tersedia melalui migration role;
- generated/explicit `tstzrange(starts_at, ends_at, '[)')`;
- partial exclusion constraint untuk resource + overlapping range pada status `APPROVED`/`CHECKED_IN`;
- `ends_at > starts_at`;
- participant count positif dan tidak melewati capacity saat submit/approval;
- version integer untuk approval/reschedule/cancel race;
- terminal booking immutable kecuali metadata correction yang diaudit.

RLS:

- owner membaca detail sendiri;
- admin membaca/memutus request booking;
- availability query melalui function/view yang hanya mengembalikan busy range;
- admin CRUD master resource/policy dan membaca tujuan booking untuk approval, tanpa akses otomatis ke laporan/helpdesk.

### E.5 Migration 010 — Equipment, loans, and loan attachments

Tables:

- `equipment_types`;
- `equipment_assets`;
- `loan_requests`;
- `loan_request_items`;
- `loan_allocations`;
- `loan_events`;
- `loan_issue_tickets` dengan FK/unique ke event dan ticket.

Attachment:

- tambah purpose `LOAN_CONDITION`;
- tambah link FK ke `loan_events`;
- pertahankan state validation, ownership, private bucket, dan protection trigger seperti attachment ticket existing.

Constraints:

- asset code unique;
- asset status allowlist: AVAILABLE, RESERVED, ON_LOAN, MAINTENANCE, RETIRED;
- exclusion constraint asset + approved/on-loan period;
- checkout requires approved allocation;
- return only once per active allocation;
- condition snapshots JSON schema validated minimally plus note;
- status asset synchronized through command/constraint trigger;
- source-to-ticket unique untuk return issue;
- deferred validation memastikan ticket ber-origin LOAN mempunyai link event yang sah saat commit.

Jangan memakai polymorphic ID sebagai sumber otorisasi. Jika satu FK generik tidak dapat dijamin, gunakan tabel event/outbox dan projection notification dengan trigger/service yang teruji.

## F. Authorization Matrix

| Capability | Reporter | Coordinator | Technician | Admin |
| --- | :---: | :---: | :---: | :---: |
| Lihat status readiness ringkas | Ya | Ya | Ya | Ya |
| Isi official readiness check | Tidak | Ya | Sesuai building scope | Tidak |
| Kelola template readiness | Tidak | Tidak | Tidak | Ya |
| Ajukan booking/loan | Ya | Tidak pada MVP | Tidak pada MVP | Tidak |
| Approve/reject booking/loan | Tidak | Tidak | Tidak | Ya |
| Checkout/return | Tidak | Tidak | Tidak | Ya |
| Buat helpdesk | Ya | Tidak secara default | Tidak secara default | Tidak |
| Triage/assign/verifikasi helpdesk | Tidak | Ya | Tidak | Tidak |
| Kerjakan helpdesk | Tidak | Untuk eksternal/manual exception | Hanya assignment aktif | Tidak |
| Kelola service/resource/asset | Tidak | Tidak | Tidak | Ya |

Jika kebutuhan pilot menuntut laboran melakukan checkout tanpa memperoleh seluruh kewenangan Admin, jangan menambah pengecualian role ad hoc. Tambahkan capability/membership model sebagai migration dan ADR terpisah.

## G. API and Command Design

### G.1 Contract rules

- Endpoint command memakai kata kerja bisnis melalui subresource (`/decisions`, `/checkout`, `/return`), bukan PATCH bebas status.
- Semua command membaca actor dari sesi.
- Mutasi berisiko race menerima `expected_version`.
- Create/approve/check-in/checkout/return memakai `Idempotency-Key`.
- Timestamp authoritative berasal dari server; waktu kejadian manual disimpan terpisah bila dibutuhkan.
- 404 untuk object di luar scope; 403 untuk aksi terlarang pada object yang boleh diketahui.
- 409 untuk version/conflict/invalid state; 422 untuk input bisnis yang tidak memenuhi policy.

### G.2 Readiness commands

- `createReadinessCheck`
- `recordReadinessResult`
- `finalizeReadinessCheck`
- `overrideReadinessStatus`
- `createTicketFromReadinessIssue`

Finalize dan ticket critical sebaiknya satu command atomik. Jika draft item disimpan bertahap, draft hanya terlihat performer/coordinator dan tidak memengaruhi status resmi.

### G.3 Booking commands

- `createBooking`
- `decideBooking(APPROVE|REJECT)`
- `rescheduleBooking`
- `cancelBooking`
- `checkInBooking`
- `completeBooking`
- `markBookingNoShow`

Availability query tidak boleh digunakan sebagai satu-satunya conflict guard; approval/auto-approval selalu memeriksa di dalam transaksi.

### G.4 Loan commands

- `createLoanRequest`
- `decideAndAllocateLoan`
- `cancelLoan`
- `checkoutLoan`
- `returnLoan`
- `createTicketFromLoanIssue`

Return dengan kerusakan dan perubahan asset ke MAINTENANCE harus commit bersama ticket/link atau rollback bersama.

### G.5 Ticket/helpdesk changes

- `createTicket` menerima domain/category dan location bersyarat;
- triage dapat mengoreksi domain/category dengan audit;
- assignment query memakai category + conditional building scope;
- list/detail copy berubah dari istilah fasilitas ke istilah domain-aware hanya pada helpdesk;
- endpoint `/tickets` tetap kompatibel; UI `/helpdesk` memakai query domain filter yang sama.

## H. UI/UX Plan

### H.1 Navigation

Navigation minimum:

- Ringkasan
- Laporan fasilitas
- Kesiapan ruang
- Booking
- Peminjaman
- Helpdesk
- Notifikasi
- Administrasi (admin)

Gunakan grouping atau responsive drawer bila item terlalu banyak; jangan memadatkan sidebar menjadi daftar panjang tanpa hierarchy.

### H.2 Readiness experience

- Building filter dan room search.
- Status card selalu menampilkan waktu pemeriksaan dan valid-until.
- Warna didampingi ikon/teks.
- Detail check membedakan public summary dan internal notes.
- QR deep link mengarah ke halaman room, lalu login/return-to bila sesi belum ada.
- `NOT_READY` menampilkan nomor ticket dan progres yang diizinkan.

### H.3 Booking experience

- Mobile default menggunakan list/time slots, desktop dapat memakai calendar.
- Search form: tanggal, waktu, durasi, gedung, kapasitas, fitur.
- Confirmation merangkum timezone, cutoff, dan policy.
- Conflict response mempertahankan input serta menawarkan kembali ke availability, bukan menghapus form.
- “Booking saya” dan “Perlu persetujuan” dipisahkan berdasarkan capability.

### H.4 Loan experience

- Requester memilih equipment type/quantity; serial asset dipilih Admin saat approval.
- Checkout/return UI menampilkan kode aset dan kondisi sebelumnya.
- Return issue memerlukan catatan; foto SHOULD setelah attachment generalization siap.
- Overdue label menjelaskan due time dan timezone.

### H.5 Helpdesk experience

- Step pertama memilih jenis bantuan.
- Form dinamis mengikuti category policy: lokasi hanya muncul bila perlu.
- Copy menggunakan “petugas” untuk IT/learning dan “teknisi” untuk fasilitas.
- Detail tetap memakai timeline, komentar, assignment, pekerjaan, dan resolusi existing.

## I. Implementation Phases and Tasks

Tidak ada task implementasi yang dimulai sebelum plan dan keputusan Section C disetujui.

### Phase 0 — Baseline and decisions

#### CLS-00 — Freeze scope and ADR

- **Scope:** setujui PRD, keputusan Section C, open questions yang memengaruhi schema, dan release boundaries.
- **Files:** PRD ini, plan ini, `docs/decisions.md`, ADR baru, `docs/traceability.md`.
- **Dependency:** persetujuan pengguna.
- **Output:** baseline ID CLS-F/FR/BR/AC dan change-control rule.
- **Acceptance:** tidak ada requirement MUST tanpa release/task/test.

#### CLS-01 — Characterization and migration safety suite

- **Scope:** snapshot behavior ticket existing, fixture migration, RLS matrix, schema counts, and backward-compatible API contracts.
- **Files:** `tests/database/`, `tests/integration/`, `tests/http/`, migration verification scripts.
- **Dependency:** CLS-00.
- **Output:** tests yang gagal bila ticket existing rusak oleh ekspansi.
- **Acceptance:** create→triage→assign→resolve→close existing tetap hijau sebelum migration baru.

### Phase 1 — Service foundation and helpdesk-ready ticket core

#### CLS-02 — Service domain schema and policies

- **Scope:** Migration 006, service catalog, conditional location/building scope, seed fiktif.
- **Files:** `supabase/migrations/`, `supabase/seed.sql`, migration contract/integration tests.
- **Dependency:** CLS-01.
- **Output:** ticket FACILITY/IT_SUPPORT/LEARNING_SUPPORT valid tanpa mengubah histori lama.
- **Acceptance:** CLS-AC08, CLS-AC09, CLS-AC10; DB lint/reset/up existing lulus.
- **Risk:** perubahan `room_id NOT NULL`; lakukan backfill dan constraint validation bertahap.

#### CLS-03 — Domain-aware ticket API and admin catalog

- **Scope:** schemas, commands, queries, reference filter, admin catalog, audit.
- **Files:** `src/modules/service-catalog/`, `src/modules/tickets/`, admin/reference routes/components.
- **Dependency:** CLS-02.
- **Output:** helpdesk request dapat memakai workflow existing dengan lokasi bersyarat.
- **Acceptance:** spoof domain/category, mismatch assignment, RLS, idempotency, and existing API contract tests.

#### CLS-04 — Notification event foundation

- **Scope:** Migration 007, generalisasi notification type, recipient/event-key dedupe, dan shared notification service.
- **Files:** migration, `src/modules/notifications/`, notification contract/integration tests.
- **Dependency:** CLS-03.
- **Output:** command lintas modul dapat membuat notifikasi recipient-scoped secara atomik tanpa menggandakan retry.
- **Acceptance:** assignment notification existing tetap lulus; nonrecipient membaca nol; event key yang sama menghasilkan satu notification.

### Phase 2 — Room readiness release

#### CLS-05 — Readiness database and RLS

- **Scope:** Migration 008, templates, items, checks, results, immutable finalization.
- **Dependency:** CLS-04.
- **Output:** readiness history dan official current projection/query.
- **Acceptance:** incomplete checklist tidak final; unauthorized inspector ditolak; expiration menghasilkan NOT_CHECKED.

#### CLS-06 — Readiness commands and issue linkage

- **Scope:** draft/finalize/override/create-ticket commands, transaction, notifications, audit.
- **Dependency:** CLS-05.
- **Output:** critical failure membuat linked facility ticket tepat satu kali.
- **Acceptance:** CLS-AC01, CLS-AC02, CLS-AC11; forced failure membuktikan rollback penuh.

#### CLS-07 — Readiness UI and QR flow

- **Scope:** list/status/detail/check form, admin template UI, authenticated QR deep link.
- **Dependency:** CLS-06.
- **Output:** Release A feature-complete di desktop/mobile.
- **Acceptance:** keyboard/mobile/error/expired/forbidden states dan QR return-to E2E.

### Phase 3 — Booking release

#### CLS-08 — Resource, policy, availability, and conflict schema

- **Scope:** Migration 009, constraints, availability query, blackout, RLS.
- **Dependency:** CLS-01; dapat berjalan setelah Phase 2 schema stabil.
- **Output:** resource dapat dicari tanpa membocorkan booking owner.
- **Acceptance:** overlap race test, adjacent interval test, blackout, capacity, timezone/DST-safe storage.

#### CLS-09 — Booking API and workflow

- **Scope:** create, decide, reschedule, cancel, check-in, complete/no-show, history, notification.
- **Dependency:** CLS-08, CLS-04.
- **Output:** lifecycle booking end-to-end.
- **Acceptance:** CLS-AC03, CLS-AC04, CLS-AC05, CLS-AC11.

#### CLS-10 — Booking UI and admin approval queue

- **Scope:** availability search, request form, my bookings, approval queue/detail, mobile list/calendar alternative.
- **Dependency:** CLS-09.
- **Output:** Release B booking path.
- **Acceptance:** conflict recovery preserves form; object-ID tampering and accessibility E2E pass.

### Phase 4 — Equipment loan release

#### CLS-11 — Equipment and loan schema

- **Scope:** Migration 010, asset catalog, allocation conflict, event history, loan attachments, dan RLS.
- **Dependency:** CLS-01.
- **Output:** serial assets and loan state are transaction-safe.
- **Acceptance:** concurrent allocation and invalid state transitions rejected.

#### CLS-12 — Loan commands and issue linkage

- **Scope:** request, approve/allocate, checkout, return, overdue query, ticket on damage.
- **Dependency:** CLS-11, CLS-03, CLS-04.
- **Output:** complete loan lifecycle integrated with facility ticket.
- **Acceptance:** CLS-AC06, CLS-AC07, CLS-AC11; rollback on ticket creation failure.

#### CLS-13 — Loan UI and admin operations

- **Scope:** equipment browse/request, my loans, approval, allocation, checkout/return, asset master.
- **Dependency:** CLS-12.
- **Output:** Release B equipment path.
- **Acceptance:** mobile asset scanning/input, validation, privacy, and overdue states E2E.

### Phase 5 — Unified helpdesk and operations

#### CLS-14 — Helpdesk UI and contextual language

- **Scope:** helpdesk create/list/detail paths over domain-aware tickets; category-driven form.
- **Dependency:** CLS-03.
- **Output:** Release C helpdesk experience without duplicated workflow.
- **Acceptance:** remote category, location-required category, assignment privacy, full CLOSED E2E.

#### CLS-15 — Unified notification inbox and filters

- **Scope:** event-specific copy/action links, booking/loan/requester notifications, inbox filters, read state, dan expiry handling di atas foundation CLS-04.
- **Dependency:** CLS-09, CLS-12, CLS-14.
- **Output:** one recipient-scoped notification center.
- **Acceptance:** retry no duplicate; nonrecipient sees zero; failed domain transaction creates no notification.

#### CLS-16 — Operational dashboard

- **Scope:** readiness summary, today bookings, overdue loans, helpdesk queue using documented metric definitions.
- **Dependency:** CLS-06, CLS-09, CLS-12, CLS-14.
- **Output:** role-aware dashboard cards and drill-down.
- **Acceptance:** counts equal source queries; Admin hanya menerima ringkasan booking/loan, sedangkan Coordinator menerima readiness dan helpdesk sesuai kewenangannya.

### Phase 6 — Hardening and release evidence

#### CLS-17 — Security, performance, accessibility, and recovery

- **Scope:** RLS audit, ID tampering, CSRF, rate limit, race/load tests, keyboard/screen-reader, backup/restore additions.
- **Dependency:** all feature tasks.
- **Output:** release evidence and known-limit report.
- **Acceptance:** every CLS-AC and NFR has pass/fail evidence; unresolved critical/high issue blocks release.

#### CLS-18 — Documentation and rollout controls

- **Scope:** OpenAPI, user/admin guide, seed/demo script, feature flags, deployment/runbook, migration order.
- **Dependency:** CLS-17.
- **Output:** reproducible local demo and reversible activation steps.
- **Acceptance:** fresh setup + upgrade setup both succeed; no real integration/PII enabled.

## J. Test Strategy

### J.1 Unit/domain tests

- readiness status derivation and expiry;
- booking duration/cutoff/check-in windows;
- loan state machine and overdue derivation;
- category location/scope policy;
- notification recipient/event-key derivation.

### J.2 Database contract and integration

- migration content and grants;
- FK/check/exclusion/partial uniqueness;
- RLS per actor/object;
- two concurrent booking approvals;
- two concurrent asset allocations;
- readiness critical issue idempotency;
- loan return + ticket rollback;
- ticket backward compatibility.

### J.3 API/HTTP

- schema errors and safe error envelope;
- CSRF/origin/idempotency/version;
- 404 object isolation;
- pagination/filter limits;
- timestamp and timezone serialization;
- no PII in availability/notification.

### J.4 E2E critical paths

1. Admin configures checklist → technician checks room → critical failure creates ticket → repair closes → recheck READY.
2. Reporter searches room → submits booking → Admin approves → reporter check-in → complete.
3. Concurrent conflicting booking leaves one winner.
4. Reporter requests equipment → Admin allocates/checks out → return good.
5. Return damaged → asset maintenance + linked facility ticket.
6. Reporter creates LMS helpdesk without room → coordinator assigns IT agent → only selected agent notified → resolved/closed.
7. Unauthorized user changes IDs for booking, loan, check, and ticket and receives no data.

### J.5 Performance fixtures

- 1.000 rooms/resources combined;
- 10.000 booking histories;
- 5.000 assets and allocations;
- 10.000 ticket/helpdesk rows;
- 10 concurrent availability/approval operations.

Dataset adalah sintetis. Load test tidak dijalankan terhadap free-tier/cloud tanpa izin.

## K. Requirement Traceability

| Requirement group | Tasks | Primary evidence |
| --- | --- | --- |
| CLS-FR01–07 / readiness | CLS-05–07 | Unit derivation, DB/RLS, readiness→ticket integration, E2E path 1 |
| CLS-FR08–15 / booking | CLS-08–10 | Exclusion/race integration, API auth, E2E paths 2–3 |
| CLS-FR16–22 / loans | CLS-11–13 | Allocation race, return rollback, E2E paths 4–5 |
| CLS-FR23–31 / helpdesk/shared | CLS-02–04, CLS-14–16 | Migration compatibility, assignment privacy, E2E paths 6–7 |
| CLS-AC01–02 | CLS-06–07 | Readiness integration + privacy UI/API |
| CLS-AC03–05 | CLS-08–10 | Booking DB race + workflow E2E |
| CLS-AC06–07 | CLS-11–13 | Loan DB race + damaged-return E2E |
| CLS-AC08–10 | CLS-02–03, CLS-14 | Conditional location + backward compatibility |
| CLS-AC11–12 | All, CLS-17 | Audit assertions + accessibility/responsive E2E |

## L. Deployment and Rollout

### L.1 Feature flags

Flags server-side:

- `FEATURE_SERVICE_DOMAINS`
- `FEATURE_READINESS`
- `FEATURE_BOOKINGS`
- `FEATURE_LOANS`
- `FEATURE_HELPDESK`

Flag menyembunyikan route/navigation dan menolak endpoint dengan controlled response. Flag tidak menggantikan RLS atau membatalkan migration.

### L.2 Rollout sequence

1. Backup dan verification query baseline.
2. Terapkan migration pada local/fresh database.
3. Jalankan full existing regression.
4. Aktifkan feature untuk akun demo fiktif.
5. Jalankan UAT per release.
6. Dokumentasikan issue dan keputusan.
7. Pilot institusional hanya setelah data owner, retention, support owner, dan hosting disetujui.

### L.3 Rollback principle

- Feature dapat dinonaktifkan tanpa menghapus tabel/data.
- Rollback aplikasi harus kompatibel dengan kolom additive.
- Migration yang membuat data baru tidak di-drop sebagai rollback pertama.
- Perubahan `room_id`/ticket constraint memerlukan forward-fix plan; backup restore hanya untuk insiden yang telah memenuhi runbook.

## M. Definition of Ready per Task

Task dapat dimulai bila:

- requirement/acceptance yang dirujuk jelas;
- dependency selesai;
- policy/open question yang mengubah schema telah diputuskan;
- migration dan rollback/forward-fix approach ditulis;
- test plan tersedia;
- tidak ada overlap edit yang tidak dipahami pada file target.

## N. Global Definition of Done

- Code review terhadap authorization dan transaksi selesai.
- Migration up pada database existing dan reset fresh lulus.
- DB lint tidak memiliki schema error.
- Lint, typecheck, unit, integration, build, dan critical E2E lulus.
- Concurrency invariant dibuktikan di database, bukan mock saja.
- RLS negatif diuji untuk setiap role.
- Loading, empty, error, forbidden, conflict, success, and expired states tersedia.
- Accessibility/responsive evidence tersedia.
- OpenAPI, panduan, decisions, traceability, seed, dan runbook diperbarui.
- Tidak ada secret/PII di repository, audit, notification, atau screenshot test.
- User menyetujui hasil release sebelum fase berikutnya dimulai.

## O. Blockers Before Implementation

### Blocking for Release A

- persetujuan bahwa coordinator dan technician boleh melakukan official readiness check;
- definisi awal checklist dan masa berlaku per jenis ruang;
- keputusan apakah critical finding wajib selalu membuat ticket otomatis.

### Blocking for Release B

- jumlah Admin operasional/pengganti dan policy waktu booking;
- daftar ruang/lab yang bookable;
- daftar equipment dan condition vocabulary;
- prosedur serah-terima fisik saat Admin melakukan checkout/return di sistem.

### Blocking for Release C/pilot

- kategori helpdesk dan owner team;
- keputusan label `TECHNICIAN` vs “Petugas” di UI;
- apakah requester ikut menerima/menolak hasil helpdesk;
- retention, analytics access, and institutional identity policy.

## P. Recommended First Implementation Slice

Setelah dokumen disetujui, slice pertama yang paling aman adalah:

1. CLS-00 — ADR dan keputusan;
2. CLS-01 — characterization tests;
3. CLS-02 — service domain schema;
4. CLS-03 — domain-aware tickets;
5. CLS-04 — notification event foundation;
6. CLS-05 — readiness schema;
7. CLS-06 — readiness commands;
8. CLS-07 — readiness UI/QR.

Booking dan loan tidak dimulai paralel sebelum migration ticket/readiness stabil, kecuali dikerjakan pada branch/ownership terpisah dengan migration ordering yang sudah dibekukan.
