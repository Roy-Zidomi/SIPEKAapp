# Implementation Plan FixFlow Campus

Status dokumen: baseline implementasi aktif; perubahan kebutuhan dicatat di `docs/decisions.md`
Tanggal audit: 21 September 2026, Asia/Jakarta  
Baseline rilis: MVP, yaitu F-001 sampai F-011 dan FR-001 sampai FR-018  

## A. Dokumen yang ditemukan dan dibaca

| Dokumen | Identitas | Fungsi acuan | Pemeriksaan | Bagian belum terbaca |
| --- | --- | --- | --- | --- |
| `docs/PRD_FixFlow_Campus.md` | PRODUCT REQUIREMENTS DOCUMENT, FixFlow Campus, versi 1.0, 20 September 2026; 2.089 baris; SHA-256 `B6E6C7D5759FD8188673E7A81EF6FD187135FEE613B58ED827EBFA1E09CC4DDC` | Sumber utama kebutuhan produk, role, izin, workflow, business rules, data, API, keamanan, acceptance criteria, dan batas rilis | Dibaca penuh, termasuk seluruh tabel, Mermaid, referensi, consistency check, dan Open Questions | Tidak ada |
| `docs/Proposal_FixFlow_Campus.docx` | Judul: Proposal FixFlow Campus - Sistem Manajemen Pemeliharaan Fasilitas Kampus; subjek penugasan internal dan eksternal; revision metadata 1; isi bertahun 2026; SHA-256 `5A4A05EE1AAE8366C0056AEAE49EF76045680F4B9863CA494ED375B836F14357` | Latar belakang, tujuan, konteks, ruang lingkup, pendekatan, jadwal, dan alasan pengembangan | Dibaca penuh: 292 paragraf, 16 tabel, header/footer, lampiran, serta 3 diagram PNG yang diperiksa visual | Tidak ada. Metadata tanggal DOCX menunjukkan 2013 dan tidak konsisten dengan isi 2026, sehingga tidak dipakai sebagai identitas versi |
| `.agents/skills/design-taste-frontend/SKILL.md` | `design-taste-frontend`, sumber lock `Leonxlnx/taste-skill`; 1.207 baris; SHA-256 file `2E064E92ACA020B2E0BAD69326FE7EA55D59005ED53D1A8CBCE1BD135D44B8B3` | Acuan frontend pengganti `design.md` sesuai koreksi eksplisit pengguna | Dibaca penuh, termasuk redesign protocol, accessibility/performance guardrails, out-of-scope, dan pre-flight | Tidak ada |

Catatan identitas: `skills-lock.json` mencatat `computedHash` paket `899b84384f74f540ea5284d9b2e9234e050998b42eacc805410b518d4226c0b3`. Nilai itu tidak diperlakukan sebagai hash byte file karena mekanisme hashing paket tidak dijelaskan di workspace.

Keputusan terbaru pengguna mengoreksi bahwa acuan ketiga adalah `SKILL.md`, bukan `design.md`. Karena `SKILL.md` sendiri menyatakan dashboard, data table, dan multi-step product UI berada di luar fokus utamanya, PRD tetap menentukan fungsi dan arsitektur informasi. `SKILL.md` dipakai pada bagian yang relevan: audit-first, konsistensi token dan bentuk, aksesibilitas, state UI, responsivitas, performa, serta pre-flight.

## B. Ringkasan pemahaman produk

FixFlow Campus adalah aplikasi web pemeliharaan korektif fasilitas kampus. Satu ticket bergerak dari pelaporan, pemeriksaan, triage, penugasan, pekerjaan, pengajuan resolusi, sampai verifikasi koordinator. Empat role akun adalah `REPORTER`, `COORDINATOR`, `TECHNICIAN`, dan `ADMIN`.

Teknisi internal memakai akun sistem. Vendor dan personel eksternal adalah data pelaksana tanpa kewajiban login. Untuk pekerjaan eksternal, koordinator mencatat informasi dari vendor tetapi identitas pelaksana dan `recorded_by` tetap berbeda. Pergantian pelaksana menutup assignment lama dan membuat assignment baru, tanpa menghapus histori atau mengulang waktu layanan.

`RESOLVED` berarti hasil telah diajukan, bukan ticket telah ditutup. Koordinator menyimpan keputusan `ACCEPTED` atau `RETURNED`; hanya keputusan `ACCEPTED` yang dapat menghasilkan `CLOSED`. Admin mengelola akun dan master data, tetapi tidak otomatis mempunyai izin operasional ticket.

## C. Kondisi repository

### C.1 Temuan aktual

- Workspace belum merupakan Git repository. Tidak ada direktori `.git`.
- Tidak ada source aplikasi, `package.json`, application lockfile, `tsconfig`, Next.js config, Tailwind config, migration, schema, seed, test, CI, `.env`, atau `.env.example`.
- Tidak ada `AGENTS.md` di workspace.
- File yang ada sebelum plan dibuat hanya PRD, proposal, `SKILL.md`, dan `skills-lock.json`.
- Tool host yang tersedia: Node.js `v24.18.0`, npm/npx `11.16.0`, Git `2.55.0.windows.2`, Docker `29.6.1`.
- `pnpm`, Yarn, Bun, Supabase CLI, dan `psql` tidak ditemukan.
- Tidak ada secret atau isi kredensial yang diperiksa.

### C.2 Status implementasi

| Area | Status | Bukti |
| --- | --- | --- |
| Dokumentasi produk | Tersedia | PRD dan proposal lengkap |
| Pedoman frontend | Tersedia dengan batas | `SKILL.md` bersifat umum dan bukan spesifikasi layar produk |
| Frontend | Belum ada | Tidak ada source atau manifest |
| API/domain | Belum ada | Tidak ada Route Handler atau service |
| Database/migration | Belum ada | Tidak ada SQL atau direktori Supabase |
| Auth/storage | Belum dikonfigurasi | Tidak ada config atau env |
| Test/CI | Belum ada | Tidak ada test runner atau workflow |
| Deployment | Belum ada | Tidak ada project config atau URL |

Repo diperlakukan sebagai greenfield. Setelah persetujuan, bootstrap harus menghasilkan repository yang dapat direproduksi, bukan menambal implementasi yang diasumsikan sudah ada.

## D. Scope MVP dan fitur yang tidak dikerjakan

### D.1 MVP yang direncanakan

- F-001 sampai F-011 dan FR-001 sampai FR-018.
- Akun empat role, registrasi mandiri langsung khusus `REPORTER`, reset kata sandi oleh Admin untuk akun yang lupa kata sandi, admin provisioning untuk role lain, login, penggantian password awal, sesi, dan logout.
- Master data gedung, ruangan, kategori fasilitas, fasilitas, kategori ticket, vendor, dan teknisi.
- Pelaporan dengan lokasi wajib, fasilitas dan foto opsional, serta idempotensi.
- Permintaan informasi, pelengkapan, triage, klasifikasi, prioritas, penolakan beralasan.
- Penugasan internal atau eksternal, satu assignment `ACTIVE`, pengisian personel vendor, dan reassignment historis.
- Aksi `START`, `WAIT`, `RESUME`, work log, resolusi, verifikasi, pembatalan, komentar, timeline, daftar, pencarian dasar, dan pagination.
- Lampiran privat dengan intent, direct upload, validasi, linking, signed read access, kuota, dan cleanup terkontrol.
- Audit, optimistic versioning, row lock, idempotency, rate limit terpusat, error contract, backup/restore, dan pengujian kritis.

### D.2 Ditunda ke Versi 1

- F-012 dan FR-019: pusat notifikasi in-app.
- F-013 dan FR-020: dashboard/ringkasan per role dan riwayat fasilitas.
- F-014 dan FR-021: `sla_rules`, snapshot target, dan indikator overdue.
- F-015 dan FR-022: rujukan ticket duplikat.
- Filter lanjutan yang dinyatakan sebagai Versi 1.

Tabel `notifications` dan `sla_rules`, endpoint dashboard, service target, dan duplicate tidak dibuat sebagai dependency tersembunyi MVP.

### D.3 Out of scope

AI/ML/CV, IoT, diagnosis otomatis, marketplace teknisi, tender/pengadaan, pembayaran, akuntansi, stok suku cadang, preventive maintenance, multi-kampus, beberapa assignment utama aktif, portal vendor, native mobile, real-time chat, WhatsApp/SMS, SSO, dan reopen ticket. Pendaftaran publik kemudian ditambahkan khusus `REPORTER` berdasarkan keputusan eksplisit pengguna.

## E. Pemetaan PRD, proposal, dan SKILL.md

| Area | PRD sebagai otoritas | Proposal sebagai konteks | SKILL.md yang relevan | Keputusan plan |
| --- | --- | --- | --- | --- |
| Produk dan role | §1-9, §24 | §1.1-1.5, §3.1-3.5 | Tidak mengatur role | Gunakan empat role dan batas objek tepat seperti PRD |
| Workflow | §8-10, FR-004 sampai FR-014 | §4.1-4.3, diagram 4.1 | State UI lengkap | Semua status hanya lewat command domain; UI menampilkan status dan aksi sah |
| Data/API | §11-14 | §4.4-4.6, diagram 4.2-4.3 | Pemisahan server/client | Modular monolith; `/api/v1`; service dan repository terpisah |
| Halaman | FR-001 sampai FR-018, §13 | §4.7 Tabel 4.5 | Audit IA, accessibility, responsive, loading/empty/error | Struktur halaman role-aware, tetapi pemeriksaan izin tetap pada API |
| Visual | NFR-07; tidak menetapkan gaya rinci | Responsif sekitar 360 px; Tailwind CSS | Prinsip token, konsistensi bentuk/warna, reduced motion, contrast | UI operasional trust-first, densitas menengah, motion minimal |
| Test | §22-23 | §5.4-5.5, Lampiran B | Pre-flight, visual/perf/accessibility | Acceptance criteria menjadi test, bukan checklist tampilan saja |
| Deployment | §15, AC-017, NFR-10 | §6.2-6.3 | Core Web Vitals dan bundle discipline | Rp0 hanya untuk demo personal yang memenuhi ketentuan |

Design read: aplikasi layanan kampus untuk pengguna internal, dengan bahasa visual trust-first dan operasional. Nilai awal adalah `DESIGN_VARIANCE 3`, `MOTION_INTENSITY 2`, `VISUAL_DENSITY 6`. Ini berarti layout konsisten, gerak hanya sebagai feedback, dan informasi cukup padat tanpa menjadi cockpit. Mode visual awal adalah light theme; dark mode bukan requirement dan aturan dark-mode consumer pada skill tidak diterapkan otomatis.

## F. Konflik, asumsi, dan kebutuhan klarifikasi

### F.1 Konflik atau perbedaan yang ditemukan

1. Proposal §3.2 memakai ID `FR-01` sampai `FR-14`, sedangkan PRD memakai `FR-001` sampai `FR-022`. Keduanya tidak dianggap ID yang sama. Implementasi dan test memakai ID PRD; ID proposal hanya dipakai sebagai rujukan konteks.
2. Proposal §4.6 memakai prefiks `/api`, sedangkan PRD §13.1 menetapkan `/api/v1`. Plan memakai `/api/v1`.
3. Proposal §4.6 mencontohkan endpoint master generik tanpa prefiks admin, sedangkan PRD §13.5 menetapkan `/admin/master-data/{entity}` dengan allowlist. Plan mengikuti PRD.
4. Proposal §3.5 menempatkan “penguatan keamanan” dan dokumentasi lengkap pada Versi 1. PRD §7, §16, §22, dan §24.1 menyatakan keamanan, audit, transaksi, serta dokumentasi yang diperlukan adalah kualitas wajib MVP. Plan mengikuti PRD dan tidak menunda keamanan.
5. Proposal §4.7 mencantumkan notification center untuk semua akun, tetapi Proposal §3.5 dan PRD menempatkan notifikasi pada Versi 1. Halaman tersebut ditunda.
6. Proposal §4.8 membahas target waktu pada “versi awal”, tetapi §3.5 dan PRD F-014 serta FR-021 menetapkannya sebagai Versi 1. MVP tidak menambahkan kolom, rule, due calculation, dashboard overdue, atau cron khusus SLA; semuanya masuk migration Versi 1.
7. `SKILL.md` mendorong pola landing page tertentu dan menyatakan dashboard/data table/multi-step UI di luar scope. Aturan landing seperti hero, logo wall, marquee, real photography, dan dual-mode consumer ditandai tidak berlaku. Prinsip accessibility, state, responsive, dependency verification, token consistency, dan performance tetap berlaku.

### F.2 Asumsi teknis yang mudah diubah

- npm dipakai sebagai package manager karena tersedia pada host; lockfile yang dihasilkan adalah `package-lock.json`.
- Node 24 dipakai hanya setelah kompatibilitas versi Next.js terpilih diverifikasi; `engines` dan CI mengunci versi yang sama.
- PostgreSQL memakai text/varchar plus `CHECK` untuk status sesuai kamus PRD, bukan enum database yang sulit dimigrasikan.
- Tailwind CSS dipakai sesuai Proposal §4.4. Komponen aksesibel dibangun dari HTML semantik; primitive pihak ketiga hanya ditambah untuk dialog/menu/select yang memang sulit dibuat benar, setelah pemeriksaan package.
- Test integrasi memakai Supabase local stack melalui Docker. Supabase CLI ditambahkan sebagai dev dependency atau dijalankan lewat mekanisme project-local setelah persetujuan, bukan diinstal global secara diam-diam.
- Data seed seluruhnya fiktif dan dapat diulang.

### F.3 Kebutuhan keputusan

- **[NEEDS CLARIFICATION] Pilot dan tata kelola:** nama unit, gedung/ruang nyata, pemilik proses, kanal darurat, izin data, retention, dan operator backup. Tidak menghalangi demo fiktif, tetapi menghalangi pilot dengan data nyata.
- **[RESOLVED FOR DEMO] Identitas pelapor:** registrasi publik menerima email umum atau institusi, langsung membuat sesi, dan selalu memprovisikan role `REPORTER`. Kata sandi yang terlupa direset Admin dengan kata sandi sementara yang wajib diganti (keputusan 2026-11-29), sehingga Supabase Auth tidak mengirim email dan tidak memerlukan custom SMTP; role lain tetap admin-provisioned.
- **[NEEDS CLARIFICATION] Kebijakan layanan:** kategori final, prioritas, jam layanan, target waktu, dan pause SLA. Tidak menghalangi MVP karena SLA berada pada Versi 1.
- **[NEEDS CLARIFICATION] Batas akademik:** tenggat, jam efektif, dan apakah backend Next.js diperbolehkan. Plan memakai Next.js Route Handlers sesuai PRD sampai ada instruksi berbeda.
- **[NEEDS CLARIFICATION] Hosting resmi:** Vercel Hobby hanya layak untuk demo personal/nonkomersial. Layanan institusi memerlukan keputusan hosting dan tata kelola baru.
- **[NEEDS CLARIFICATION] Segregasi verifikasi vendor:** PRD mengizinkan koordinator yang sama melakukan pencatatan vendor dan verifikasi sebagai dua aksi pada MVP. Jika organisasi mewajibkan dua orang berbeda, model assignment/approval dan data uji perlu disesuaikan.

Tidak ada blocker material untuk memulai implementasi lokal berbasis data fiktif setelah plan disetujui. Keputusan di atas menjadi blocker sebelum pilot resmi atau data nyata.

## G. Arsitektur serta kelayakan deployment gratis

### G.1 Arsitektur

Modular monolith Next.js dengan empat lapisan:

1. **Presentation:** App Router pages, server components untuk pembacaan, client leaf untuk formulir/interaksi.
2. **HTTP/API:** Route Handlers `/api/v1`, session/CSRF/origin guard, schema validation, error mapping, request ID.
3. **Domain services:** command spesifik seperti `triageTicket`, `assignTicket`, `reassignTicket`, `submitResolution`, dan `verifyResolution`. Tidak ada PATCH status bebas.
4. **Repository/transaction:** query Postgres terparameterisasi, transaksi satu koneksi, `SELECT ... FOR UPDATE`, optimistic `version`, constraint, dan audit.

Supabase Auth mengelola kredensial dan identitas. PostgreSQL skema privat menyimpan domain. Supabase Storage bucket privat menyimpan foto. Browser tidak memiliki kredensial SQL atau service-role key. Upload menggunakan intent dan URL terbatas, lalu server memvalidasi serta menautkan metadata.

### G.2 Struktur target

```text
src/
  app/
    (auth)/login/page.tsx
    (workspace)/layout.tsx
    (workspace)/reports/page.tsx
    (workspace)/reports/new/page.tsx
    (workspace)/reports/[ticketId]/page.tsx
    (workspace)/queue/page.tsx
    (workspace)/work/page.tsx
    (workspace)/verification/page.tsx
    (workspace)/admin/users/page.tsx
    (workspace)/admin/master-data/[entity]/page.tsx
    (workspace)/admin/operations/page.tsx
    api/v1/...
  components/
    ui/
    forms/
    reports/
    assignments/
    work/
    feedback/
  modules/
    identity/
    access/
    master-data/
    tickets/
    assignments/
    work/
    attachments/
    history/
  lib/
    auth/
    db/
    http/
    validation/
    security/
supabase/
  migrations/
  seed.sql
tests/
  unit/
  integration/
  api/
  e2e/
  fixtures/
docs/
  adr/
  api/
  runbooks/
```

### G.3 Database dan migration

Urutan migration MVP:

1. Extensions yang diperlukan, schema privat, database roles, `roles`, `users`, dan privilege minimum.
2. `buildings`, `rooms`, `facility_categories`, `facilities`, `ticket_categories`, `vendors`, `technicians`, `service_settings`.
3. `tickets`, `ticket_comments`, `ticket_status_histories`, `activity_logs`.
4. `ticket_assignments`, `work_logs`, `resolutions`, `verifications`.
5. `attachments`, storage bucket/policies, intent status, dan quota reservation.
6. `idempotency_keys`, `rate_limit_buckets`, index, append-only privilege, dan housekeeping support.
7. Seed fiktif dan verification queries.

Constraint kunci:

- `roles.code` unik dan hanya empat nilai.
- Teknisi `INTERNAL` wajib mempunyai `user_id` TECHNICIAN dan tanpa `vendor_id`; `EXTERNAL` sebaliknya.
- Fasilitas harus berada pada `room_id` ticket.
- Assignment internal/eksternal eksklusif.
- Partial unique index satu `ticket_assignments.status='ACTIVE'` per ticket.
- `ACTIVE` jika dan hanya jika `ended_at IS NULL`.
- Partial unique index satu `resolutions.status='PENDING'` per ticket.
- `verifications.resolution_id` unik.
- FK historis memakai `RESTRICT` atau non-destructive deactivation.
- Idempotency primary key `(actor_id, operation, key)` dan request hash wajib sama saat replay.
- Histori tidak mempunyai endpoint update/delete dan runtime role tidak diberi privilege mutasi isi lama.

### G.4 Authentication dan authorization

Registrasi publik hanya menerima profil pelapor. Trigger database memilih role `REPORTER` secara konstan dan tidak membaca role dari metadata klien. Registrasi langsung membuat sesi tanpa konfirmasi email; kata sandi yang terlupa direset Admin, tanpa email. Akun `COORDINATOR`, `TECHNICIAN`, dan `ADMIN` tetap dibuat administrator; vendor tetap master data tanpa login pada MVP.

| Operasi | REPORTER | COORDINATOR | TECHNICIAN | ADMIN |
| --- | --- | --- | --- | --- |
| Membuat ticket | Ya, sebagai diri sendiri | Tidak melalui alur reporter | Tidak melalui alur reporter | Tidak otomatis |
| Membaca ticket | Milik sendiri | Scope unit | Assignment aktif dan arsip kontribusi terbatas | Tidak otomatis |
| Triage/assign/reassign | Tidak | Ya | Tidak | Tidak otomatis |
| Work internal | Tidak | Tidak atas nama teknisi | Assignment aktif miliknya | Tidak |
| Work eksternal | Tidak | Ya, sebagai pencatat vendor | Tidak | Tidak |
| Submit resolution | Tidak | Hanya eksternal | Hanya internal aktif | Tidak |
| Verify | Tidak | Ya | Tidak | Tidak |
| Master/account | Tidak | Referensi read terbatas | Referensi read terbatas | Ya |

Semua keputusan menggunakan actor dari sesi server. Role, owner, `recorded_by`, `verified_by`, dan assignment tidak diterima sebagai sumber kebenaran dari payload client. Objek di luar scope memakai 404 untuk mencegah enumeration; aksi terlarang pada objek yang boleh diketahui memakai 403.

### G.5 Workflow command

`SUBMITTED -> NEED_INFORMATION | TRIAGED | REJECTED | CANCELLED`  
`NEED_INFORMATION -> SUBMITTED | CANCELLED`  
`TRIAGED -> ASSIGNED | CANCELLED`  
`ASSIGNED -> IN_PROGRESS | ASSIGNED(reassign) | CANCELLED`  
`IN_PROGRESS -> WAITING | RESOLVED | ASSIGNED(reassign) | CANCELLED`  
`WAITING -> IN_PROGRESS | ASSIGNED(reassign) | CANCELLED`  
`RESOLVED -> CLOSED | IN_PROGRESS`  
`CLOSED | REJECTED | CANCELLED` terminal.

Reassignment dan verification memakai row lock, pemeriksaan `expected_version`, idempotency, audit, serta commit tunggal. Kegagalan satu langkah menggagalkan seluruh perubahan SQL.

### G.6 Kontrak API dan error

Respons sukses menggunakan `{ "data": ... }` dan daftar menambahkan `{ "meta": { "pagination": ... } }`. Error menggunakan:

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "Data telah berubah. Muat ulang sebelum mencoba kembali.",
    "field_errors": {}
  },
  "request_id": "uuid"
}
```

HTTP status mengikuti PRD §13.5: 400, 401, 403, 404, 409, 413, 415, 422, 429, 500, dan 503. Error tidak mengirim SQL, stack trace, token, signed URL lama, atau detail objek di luar akses.

### G.7 Environment yang direncanakan

Nama saja, tanpa nilai secret:

- `APP_ORIGIN`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` bila SDK direct upload membutuhkannya
- `SUPABASE_SERVICE_ROLE_KEY`
- `DATABASE_URL`
- `DATABASE_MIGRATION_URL`
- `CSRF_SECRET`
- `IDEMPOTENCY_HASH_SECRET`
- `RATE_LIMIT_HASH_SECRET`

Kebutuhan setiap variabel dan klasifikasi public/server-only didokumentasikan dalam `.env.example` serta startup validation. Preview deployment tidak boleh memakai data demo utama tanpa keputusan eksplisit.

### G.8 Kelayakan Rp0, diverifikasi 21 September 2026

- Vercel Hobby masih gratis untuk proyek personal dan aplikasi kecil, tetapi fair use membatasi penggunaan ke personal/nonkomersial. Alokasi yang tercantum saat pemeriksaan mencakup 100 GB Fast Data Transfer, 10 GB Fast Origin Transfer, 1 juta Edge Requests, 4 CPU-hours, 360 GB-hours provisioned memory, dan 1 juta Function Invocations. Ketika batas Hobby terlampaui, fitur dapat berhenti sampai periode pemulihan yang dijelaskan penyedia. Sumber: [Vercel Hobby Plan](https://vercel.com/docs/plans/hobby).
- Vercel Hobby cron paling sering sekali per hari dan waktu eksekusinya tidak presisi. MVP tidak bergantung pada cron; overdue Versi 1 dihitung saat baca dan cleanup dapat dijalankan admin dalam batch. Sumber: [Vercel Cron Usage and Pricing](https://vercel.com/docs/cron-jobs/usage-and-pricing).
- Supabase Free saat pemeriksaan menyediakan dua project gratis, 500 MB database per project, 1 GB storage, 5 GB egress, 5 GB cached egress, dan 50.000 MAU. Free project beraktivitas rendah dapat dijeda setelah sekitar tujuh hari. Sumber: [Supabase billing](https://supabase.com/docs/guides/platform/billing-on-supabase), [Supabase pricing](https://supabase.com/pricing), dan [project pausing](https://supabase.com/docs/guides/platform/free-project-pausing).
- SMTP bawaan Supabase hanya untuk eksplorasi/demo, hanya mengirim ke anggota tim yang telah diotorisasi, dibatasi saat pemeriksaan menjadi 2 pesan/jam, dan tanpa SLA. SIPEKA tidak memakai email Supabase Auth: registrasi tanpa konfirmasi email, dan pemulihan kata sandi dilakukan Admin (keputusan 2026-11-29). Sumber: [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp).
- Automatic daily backup tidak tersedia untuk Free. Free project harus melakukan logical dump sendiri, dan backup database tidak memuat byte object Storage. Sumber: [Supabase Database Backups](https://supabase.com/docs/guides/platform/backups).
- Bucket privat dan signed URL bertenggat didukung. Signed URL yang sudah diterbitkan tidak ikut tercabut saat Auth key berubah, dan cache TTL dapat bertahan berbeda dari token expiry. Aplikasi harus memeriksa izin sebelum penerbitan, memakai expiry pendek, menyelaraskan cache policy, dan tidak mencatat URL ke log. Sumber: [Supabase Storage Buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals) dan [Serving assets from Storage](https://supabase.com/docs/guides/storage/serving/downloads).

Kesimpulan: deployment Rp0 realistis untuk demo personal/nonkomersial dan uji kecil dengan data fiktif, guardrail upload, tanpa email produksi, tanpa scheduler sering, dan backup manual. Rp0 belum dapat dinyatakan layak untuk layanan resmi institusi.

## H. Implementation plan per fase

Setiap task di bawah baru dieksekusi setelah kalimat persetujuan yang diminta pengguna.

### Fase 0. Baseline dan bootstrap

#### FF-00 - Bekukan baseline requirement dan keputusan

- Tujuan/scope: membuat ADR scope MVP, daftar keputusan, matriks requirement, dan aturan perubahan scope.
- Referensi: PRD §5-10, §23-24, Open Questions; Proposal §1.5, §3.4-3.6; koreksi pengguna tentang `SKILL.md`.
- File/modul: `docs/adr/0001-mvp-scope.md`, `docs/traceability.md`, `docs/decisions.md`.
- Dependency: persetujuan plan.
- Hasil: satu baseline yang membedakan MVP, V1, out-of-scope, requirement, dan asumsi.
- Test/acceptance: seluruh F-001 sampai F-011, FR-001 sampai FR-018, AC-001 sampai AC-011, AC-016, AC-017, dan NFR terkait terpetakan tanpa ID rekaan.
- Risiko/blocker: keputusan pilot tetap terbuka, tetapi ditandai dan tidak diisi dengan data rekaan.

#### FF-01 - Bootstrap repository dan toolchain

- Tujuan/scope: inisialisasi Git, Next.js TypeScript, npm lockfile, lint, typecheck, test runner, Playwright, Tailwind, env validation, dan struktur modul.
- Referensi: PRD §14-15, NFR-06; Proposal §4.4, §6.1; SKILL §3.F.
- File/modul: `package.json`, `package-lock.json`, `next.config.*`, `tsconfig.json`, lint config, Playwright/Vitest config, `.gitignore`, `.env.example`, `src/`, `tests/`.
- Dependency: FF-00; verifikasi kompatibilitas Node/Next saat eksekusi.
- Hasil: app kosong dapat lint, typecheck, test, dan production build dengan versi terkunci.
- Test/acceptance: fresh install dari lockfile berhasil; tidak ada secret; route health minimal tidak membocorkan detail.
- Risiko/blocker: repository belum memiliki Git dan Supabase CLI. Instalasi dependency memerlukan akses registry dan persetujuan bila sandbox meminta.

### Fase 1. Fondasi data, keamanan, dan UI

#### FF-02 - Database schema, privilege, migration, dan seed

- Tujuan/scope: membangun seluruh tabel MVP, constraint, index, runtime/migration roles, seed fiktif, dan verification queries.
- Referensi: FR-002 sampai FR-018; BR-002, BR-003, BR-008, BR-009, BR-013, BR-015, BR-017, BR-018; PRD §11-12.
- File/modul: `supabase/migrations/*.sql`, `supabase/seed.sql`, `tests/integration/db/`.
- Dependency: FF-01.
- Hasil: schema dapat dibuat ulang; data fiktif empat role, dua reporter, dua koordinator, dua teknisi, dua vendor, dan skenario historis tersedia.
- Test/acceptance: FK/check/partial unique bekerja; dua assignment aktif dan dua resolution PENDING ditolak; rollback dan seed idempotent diuji.
- Risiko/blocker: aturan lintas tabel tidak boleh dipalsukan sebagai row `CHECK`; perlu service transaction atau constraint trigger yang teruji.

#### FF-03 - HTTP foundation, config, transaction, dan error contract

- Tujuan/scope: request ID, response envelope, Zod schema, database pool kecil, transaction helper, idempotency, rate limit, CSRF, Origin, dan cache policy.
- Referensi: BR-016, BR-017, BR-018, BR-019, BR-020; PRD §13.1, §16, §18; NFR-04, NFR-05.
- File/modul: `src/lib/config/`, `src/lib/db/`, `src/lib/http/`, `src/lib/security/`, `src/lib/validation/`.
- Dependency: FF-01, FF-02.
- Hasil: semua Route Handler memakai guard dan error mapper yang sama.
- Test/acceptance: malformed JSON, stale version, reused idempotency key, rate limit, CSRF, dan dependency failure menghasilkan status/shape tepat tanpa commit parsial.
- Risiko/blocker: counter serverless wajib terpusat di database, bukan module memory.

#### FF-04 - Authentication, provisioning, dan authorization policy

- Tujuan/scope: login, me, refresh/session handling, password awal, logout, admin user management, profile readiness, status aktif, policy per role/objek.
- Referensi: F-001; FR-001, FR-002; BR-001, BR-002, BR-019; AC-001; PRD §5, §16.
- File/modul: `src/modules/identity/`, `src/modules/access/`, `src/app/api/v1/auth/`, `src/app/api/v1/admin/users/`, `tests/api/auth/`.
- Dependency: FF-02, FF-03; Supabase local Auth.
- Hasil: empat role dapat login; profil parsial/nonaktif ditolak; admin terakhir dan self role escalation ditolak.
- Test/acceptance: TC-01 dan AC-001; logout menghapus cookie; actor/role payload diabaikan; provisioning lintas Auth/DB mempunyai state pemulihan dan tidak memberi akses sementara.
- Risiko/blocker: provisioning Auth dan SQL bukan satu transaksi. Verifikasi pencabutan session secara otoritatif harus dibuktikan dengan dokumentasi/API Supabase saat fase dimulai.

#### FF-05 - UI foundation dan navigation role-aware

- Tujuan/scope: shell, semantic tokens, typography, spacing, forms, status badge, feedback states, responsive navigation, focus, session-expired/forbidden/conflict states.
- Referensi: NFR-07; Proposal §3.3, §4.7; SKILL §4.5-4.7, §6, §11, §14 yang relevan.
- File/modul: `src/app/(auth)/`, `src/app/(workspace)/layout.tsx`, `src/components/ui/`, `src/components/feedback/`, global styles.
- Dependency: FF-01, FF-04.
- Hasil: shell bekerja pada 360 px, tablet, desktop; menu hanya menampilkan capability relevan tanpa dianggap sebagai enforcement.
- Test/acceptance: keyboard navigation, focus visible, label/error linkage, contrast, loading/empty/error/forbidden, reduced motion, dan no-horizontal-overflow.
- Risiko/blocker: tidak ada spesifikasi visual produk yang rinci; keputusan visual minimal harus tetap mudah diubah dan diverifikasi screenshot.

### Fase 2. Pelaporan, triage, data induk, dan lampiran

#### FF-06 - Master data dan service settings minimum

- Tujuan/scope: CRUD terkendali/soft deactivate untuk entity allowlist, reference data tersaring, serta penolakan deactivation yang merusak tugas aktif.
- Referensi: F-002; FR-003; BR-003, BR-008, BR-015; AC-002.
- File/modul: `src/modules/master-data/`, `src/app/api/v1/admin/master-data/`, admin pages, integration/API tests.
- Dependency: FF-02 sampai FF-05.
- Hasil: admin mengelola referensi; pengguna lain hanya membaca pilihan aktif yang aman.
- Test/acceptance: AC-002, TC-16; code unik, facility-room relation, technician account/vendor shape, dan histori tetap utuh.
- Risiko/blocker: master nyata menunggu keputusan pilot; seed tetap fiktif.

#### FF-07 - Ticket create, list, detail, information, triage, comment, timeline

- Tujuan/scope: laporan baru, list/object scoping sebelum pagination, detail field filtering, request/provide information, triage, reject, komentar, dan timeline.
- Referensi: F-003, F-004, F-009; FR-004, FR-005, FR-006, FR-015, FR-016, FR-018; BR-003, BR-004, BR-005, BR-006, BR-007, BR-016, BR-017; AC-003, AC-004, AC-009.
- File/modul: `src/modules/tickets/`, `src/modules/history/`, `/api/v1/tickets*`, report/queue/detail pages.
- Dependency: FF-03 sampai FF-06.
- Hasil: reporter membuat dan memantau ticket; koordinator melakukan pemeriksaan; daftar stabil dan aman.
- Test/acceptance: TC-02, TC-03, TC-04, TC-13, TC-17; AC-003, AC-004, AC-009; total/cuplikan tidak bocor; terminal ticket tidak menerima komentar baru.
- Risiko/blocker: emergency contact kosong harus menghasilkan instruksi netral, bukan nomor rekaan.

#### FF-08 - Attachment intent, validation, linking, access, dan cleanup

- Tujuan/scope: direct upload privat, reservasi kuota, signature/decode, maximum 2.000.000 byte, 3 berkas per aksi, 12.000.000 byte per ticket, link atomic, signed read URL, dan cleanup batch.
- Referensi: F-010; FR-017; BR-018, BR-020; AC-010; PRD §16 upload/privacy.
- File/modul: `src/modules/attachments/`, `/api/v1/attachments/`, upload UI, storage policies, tests.
- Dependency: FF-02, FF-03, FF-04, FF-07; Supabase Storage local/test project.
- Hasil: hanya file `LINKED` berizin yang dapat dibaca; kegagalan file tidak membatalkan ticket teks.
- Test/acceptance: TC-03, TC-14, TC-15; MIME spoof, corrupt image, oversize/dimension, cross-owner linking, expired intent, quota, failed upload, dan permission changed diuji.
- Risiko/blocker: SQL dan object storage tidak atomik. State machine serta cleanup tidak boleh diklaim sebagai transaksi tunggal lintas layanan.

### Fase 3. Penugasan, pekerjaan, resolusi, dan verifikasi

#### FF-09 - Assignment internal/eksternal, personnel, dan reassignment

- Tujuan/scope: assign pertama, handler shape, personel eksternal opsional, reassign, previous chain, active permission revocation, version/idempotency/concurrency.
- Referensi: F-005; FR-007, FR-008, FR-009; BR-008, BR-009, BR-010, BR-011, BR-017; AC-005, AC-016.
- File/modul: `src/modules/assignments/`, `/api/v1/tickets/[id]/assignments`, `/api/v1/assignments/[id]/personnel`, assignment UI/tests.
- Dependency: FF-02 sampai FF-08.
- Hasil: satu assignment aktif dan histori pergantian utuh untuk jalur internal serta eksternal.
- Test/acceptance: TC-05, TC-06, TC-07, TC-08; AC-005, AC-016; race dua koordinator menghasilkan satu commit dan satu 409.
- Risiko/blocker: permission harus diperiksa lagi setelah row lock, bukan hanya sebelum transaksi.

#### FF-10 - Work transitions dan work logs

- Tujuan/scope: START, WAIT, RESUME, log append-only, correction link, visibility, occurred/recorded times, performer snapshot, pencatatan vendor.
- Referensi: F-006; FR-010, FR-011; BR-007, BR-011, BR-012; AC-006.
- File/modul: `src/modules/work/`, transition/work-log endpoints, technician/coordinator work UI, tests.
- Dependency: FF-09.
- Hasil: teknisi aktif mencatat internal; koordinator mencatat eksternal; teknisi lama tidak dapat menulis.
- Test/acceptance: TC-06, TC-08, TC-09, AC-006; WAIT reason wajib; future time ditolak; reporter tidak melihat `INTERNAL`.
- Risiko/blocker: UX harus menampilkan jelas “pelaksana” dan “dicatat oleh” agar audit tidak menyesatkan.

#### FF-11 - Resolution, verification, cancellation, dan terminal integrity

- Tujuan/scope: submit resolution PENDING, return/accept, pengajuan ulang immutable, close assignment, cancel beralasan, terminal guards.
- Referensi: F-007, F-008, F-011; FR-012, FR-013, FR-014; BR-013, BR-014, BR-017; AC-007, AC-008, AC-011.
- File/modul: resolution/verification services dan endpoints, verification queue/detail actions, tests.
- Dependency: FF-09, FF-10.
- Hasil: tidak ada `CLOSED` tanpa verification ACCEPTED; RETURNED membuat resolution baru pada pengajuan berikutnya; CANCELLED terpisah dari selesai.
- Test/acceptance: TC-09, TC-10, TC-11, TC-12; AC-007, AC-008, AC-011; fault injection membuktikan rollback penuh.
- Risiko/blocker: koordinator yang mencatat vendor dan memverifikasi harus melakukan dua command terpisah dengan timestamp/audit berbeda.

### Fase 4. Hardening, bukti, dan kesiapan deployment

#### FF-12 - Security and resilience hardening

- Tujuan/scope: exhaustive authorization matrix, CSRF/session, XSS, SQLi, secret scan, cache leakage, retry/network uncertainty, dependency failure, rate limit multi-instance.
- Referensi: PRD §16, §18; NFR-02, NFR-03, NFR-04, NFR-08; TC-01, TC-03, TC-07, TC-11, TC-13, TC-14, TC-15, TC-17.
- File/modul: security/API/integration tests, headers/config, runbook incident.
- Dependency: seluruh fitur MVP.
- Hasil: tidak ada temuan critical/high terbuka pada alur inti.
- Test/acceptance: lint, typecheck, unit, integration, API, E2E, build, secret scan; browser A tidak memperoleh cache/signed URL milik B; simulasi Auth/DB/Storage tidak tersedia menampilkan gangguan dan tidak mengklaim data tersimpan.
- Risiko/blocker: session revocation dan signed URL semantics harus diuji dengan provider nyata sebelum klaim deployment-ready.

#### FF-13 - E2E, performance, accessibility, visual, dan recovery

- Tujuan/scope: dua jalur end-to-end, 1.000 ticket/10 concurrent users, keyboard/screen-reader check, screenshot pada 360/768/1440, backup SQL/object manifest, restore drill.
- Referensi: PRD §17, §22-23; NFR-01, NFR-07, NFR-09; Proposal §5.4-5.5, Lampiran B.
- File/modul: `tests/e2e/`, load scripts, `docs/test-reports/`, `docs/runbooks/backup-restore.md`.
- Dependency: FF-12.
- Hasil: bukti aktual yang membedakan pass/fail/not tested; recovery mencakup data, object, dan pemetaan identitas.
- Test/acceptance: TC-01 sampai TC-17 yang MVP, AC-001 sampai AC-011 dan AC-016; p95 target dilaporkan dengan kondisi; screenshot dan accessibility findings tercatat.
- Risiko/blocker: acceptance user 6-10 orang dan data operasional memerlukan koordinasi eksternal, sehingga dapat tetap belum diuji meskipun implementasi lokal selesai.

#### FF-14 - Dokumentasi dan deployment readiness

- Tujuan/scope: setup, env, migration/seed, akun uji, OpenAPI, runbook, quota, demo script, release checklist, dan smoke test plan. Tidak melakukan public deployment tanpa izin baru.
- Referensi: AC-017, NFR-10, PRD §15, §17.1, §25-26; Proposal §6.2-6.3.
- File/modul: `README.md`, `.env.example`, `docs/api/openapi.yaml`, `docs/runbooks/`, `docs/demo.md`, deployment config.
- Dependency: FF-13; keputusan akun layanan untuk deploy aktual.
- Hasil: status dapat dinyatakan “siap dideploy” secara lokal, terpisah dari “deployment berhasil”.
- Test/acceptance: clean setup rehearsal; production build; migration dry-run; smoke checklist internal/eksternal; kuota dan recovery terdokumentasi.
- Risiko/blocker: deployment publik, database produksi, domain, dan metode pembayaran tidak diizinkan oleh persetujuan implementasi lokal.

### Backlog Versi 1, tidak dieksekusi dalam baseline MVP

| Task | Scope | Dependency | Acceptance |
| --- | --- | --- | --- |
| FF-V1-01 | F-012, FR-019, BR-021 notifications | MVP stabil | AC-012, TC-18 |
| FF-V1-02 | F-013, FR-020, BR-022 dashboard dan facility history | Metrik disetujui | AC-013, TC-19 bagian agregat |
| FF-V1-03 | F-014, FR-021, BR-010, BR-023 service targets dan overdue | Kebijakan target disetujui | AC-014, TC-19 |
| FF-V1-04 | F-015, FR-022, BR-024 duplicate reference | MVP triage stabil | AC-015, TC-20 |

> Pembaruan 29 September 2026: notification assignment privat telah direalisasikan oleh keputusan lanjutan. Rancangan ekspansi kesiapan ruang, booking/peminjaman, dan helpdesk berada pada [PRD Campus Learning Services](./PRD_CAMPUS_LEARNING_SERVICES.md) serta [Implementation Plan Campus Learning Services](./IMPLEMENTATION_PLAN_CAMPUS_LEARNING_SERVICES.md); keduanya masih draft dan belum mengotorisasi implementasi.

## I. Matriks requirement ke implementasi dan test

Status diperbarui setelah implementasi dan verifikasi lokal. `Lulus lokal` berarti bukti aktual tersedia pada host pengembangan; hal itu tidak menggantikan acceptance pengguna atau smoke test cloud.

| Requirement | Halaman/komponen | Endpoint/service | Tabel/constraint | Test | Status |
| --- | --- | --- | --- | --- | --- |
| F-001; FR-001, FR-002; AC-001 | Login, password awal, admin users | `/api/v1/auth/*`, `/api/v1/admin/users*`, identity/access | `roles`, `users`, Auth profile readiness | TC-01; auth/session/role spoof tests | Implemented; authenticated E2E lulus lokal |
| F-002; FR-003; AC-002 | Admin master data, reference selects | `/api/v1/admin/master-data/*`, `/reference-data` | master tables, technician shape, FK RESTRICT | TC-16; deactivate/historical tests | Implemented; create technician E2E lulus, historical test tertunda |
| F-003; FR-004; AC-003 | Laporan baru, success/error/upload state | `POST /api/v1/tickets`, createTicket | `tickets`, history, idempotency | TC-02, TC-03 | Implemented; create ticket + RLS insert lulus, Storage tertunda |
| F-004; FR-005, FR-006; AC-004 | Queue, information form, triage form | information/triage commands | ticket/comment/history/version | TC-04 | Implemented; triage E2E lulus, information branch belum E2E |
| F-005; FR-007, FR-008, FR-009; AC-005, AC-016 | Assignment/reassignment UI | assignments/personnel commands | partial unique ACTIVE, previous chain | TC-05, TC-06, TC-07, TC-08 | Implemented; internal assignment dan race test lulus |
| F-006; FR-010, FR-011; AC-006 | Work detail, WAIT/RESUME/log forms | transitions/work-logs | `work_logs`, active assignment guard | TC-06, TC-08, TC-09 | Implemented; START dan work log E2E lulus |
| F-007; FR-012; AC-007 | Submit result form | createResolution | partial unique PENDING | TC-09, TC-10 | Implemented; resolution E2E lulus |
| F-008; FR-013; AC-008 | Verification queue/action | verifyResolution | unique verification, atomic close | TC-10, TC-11 | Implemented; verification sampai CLOSED E2E lulus |
| F-009; FR-015, FR-016, FR-018; AC-009 | Lists, detail, comments, timeline | list/detail/comments/timeline | scoped indexes, append-only history | TC-13, TC-17 | Implemented; detail E2E dan contract test lulus |
| F-010; FR-017; AC-010 | Upload/access/failed-upload UI | attachment intent/complete/cancel/access | attachment state, private bucket policies | TC-03, TC-14, TC-15 | Implemented; provider Storage integration tertunda |
| F-011; FR-014; AC-011 | Cancel action and terminal view | cancelTicket | terminal reason, assignment end | TC-12 | Implemented; full E2E branch tertunda |
| BR-017; AC-016; NFR-04 | Conflict/retry feedback | transaction/idempotency/version layer | locks, version, idempotency key | TC-03, TC-07, TC-11, TC-15 | Implemented; concurrency dan constraint test lulus |
| NFR-02, NFR-08 | Forbidden/session-expired/file privacy states | authz/security middleware | least privilege, private storage | TC-01, TC-02, TC-03, TC-13, TC-14, TC-17 | Implemented; Auth dan RLS inti lulus, Storage tertunda |
| NFR-01, NFR-05 | Paginated responsive lists | read services | planned indexes, page max 50 | performance test 1.000 ticket/10 pengguna | Implemented; load test tertunda |
| NFR-07 | Seluruh aksi utama | N/A | N/A | keyboard, screen-reader, screenshot 360/768/1440 | Responsive public E2E lulus; audit aksesibilitas penuh tertunda |
| NFR-09 | Admin runbook only | operator process | dump + object manifest | TC-21 restore drill | Runbook implemented; restore drill tertunda |
| AC-017; NFR-10 | Demo script dan deployment docs | health/smoke flow | free-tier project only | TC-22 setelah izin deploy | Docs dan health implemented; cloud smoke menunggu izin |
| F-012, F-013, F-014, F-015 | V1 pages | V1 endpoints | `notifications`, `sla_rules`, optional columns | TC-18, TC-19, TC-20; AC-012, AC-013, AC-014, AC-015 | Ditunda ke Versi 1 |

## J. Hasil audit plan setelah membaca ulang dokumen

| Audit | Status | Catatan |
| --- | --- | --- |
| Semua dokumen wajib telah dibaca | PASS | PRD, seluruh isi/diagram proposal, dan SKILL.md diperiksa |
| Seluruh requirement MVP terpetakan | PASS | F-001 sampai F-011, FR-001 sampai FR-018, AC dan NFR terkait ada pada task/matriks |
| Tidak ada fitur di luar scope | PASS | V1 dan future dipisahkan; tidak ada AI, marketplace, pembayaran, portal vendor, atau multi-team |
| Role dan akses per objek sesuai | PASS pada plan | Admin tidak menjadi operator otomatis; reporter/technician dibatasi objek |
| Jalur internal dan eksternal tercakup | PASS | Assign, work log, resolution, verification, dan E2E keduanya direncanakan |
| Reassignment menjaga histori | PASS | Assignment lama diakhiri, previous chain, snapshot, timestamp, dan permission revocation direncanakan |
| Status dan kewenangan verifikasi sesuai | PASS | RESOLVED bukan CLOSED; verification hanya koordinator |
| Database dan API mendukung alur | PASS pada rancangan | Constraint, transaction, command endpoint, idempotency, dan error contract dipetakan |
| Halaman mengikuti acuan frontend | GAP non-blocking | SKILL.md bukan spesifikasi dashboard. Plan memakai prinsip relevan dan mewajibkan visual/accessibility evidence |
| Loading/empty/error/validation/success/forbidden/conflict tersedia | PASS pada plan | Masuk FF-03, FF-05, dan tiap alur |
| Kegagalan dan request berulang direncanakan | PASS | Network uncertainty, provider failure, rollback, idempotency, race, dan quota diuji |
| Deployment gratis realistis | PASS bersyarat | Layak untuk demo personal/nonkomersial; tidak layak diklaim untuk institusi tanpa keputusan hosting |
| Acceptance criterion mempunyai test | PASS | AC-001 sampai AC-011, AC-016, AC-017 terpetakan; V1 dipisahkan |
| Kondisi implementasi saat ini terverifikasi | PASS lokal | Build, migration reset/lint, database integration, dan E2E terautentikasi telah dijalankan; test operasional yang tertunda dinyatakan eksplisit |
| Pilot resmi dan data nyata siap | BLOCKED | Menunggu keputusan unit, identitas, governance, retention, emergency channel, dan hosting resmi |

Pembacaan ulang khusus memeriksa: empat role, admin nonoperasional, vendor tanpa akun, pelaksana dan pencatat berbeda, satu assignment aktif, histori reassignment, RESOLVED versus CLOSED, verifikasi koordinator, cancellation, file privat, concurrency, V1 separation, serta AC deployment. Tidak ditemukan requirement MVP yang sengaja dihapus dari plan.

## K. Status kesiapan untuk implementasi

Plan siap dieksekusi untuk **implementasi lokal MVP dengan data fiktif** setelah persetujuan eksplisit. Implementasi belum dimulai. Repository masih greenfield dan tidak ada lint, test, build, migration, atau deployment yang dapat diklaim lulus.

Pilot resmi, akun nyata, dan deployment institusional tetap **BLOCKED** sampai kebutuhan pada F.3 diputuskan. Persetujuan implementasi lokal tidak akan dianggap sebagai izin deployment publik, pembuatan project eksternal, perubahan database produksi, pembelian layanan, atau pengisian metode pembayaran.

Plan dan audit dokumen sudah disiapkan. Implementasi belum dimulai dan menunggu persetujuan.
