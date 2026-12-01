/**
 * Booking demo data on top of scripts/seed-demo.ts: more rooms people can book, a
 * few closures, and two weeks of bookings, so the weekly schedule looks lived in and
 * the Admin has requests to decide during a demo. Everything goes through the public
 * HTTP API, as the Admin and the demo reporters, so rules, notifications and the
 * activity log come out as in real use. All names and purposes are fictional.
 *
 * WARNING: it writes to whatever server SEED_BASE_URL names, production included.
 *
 *   node --env-file=.env.seed.local --import tsx scripts/seed-booking-demo.ts
 *
 * SEED_BASE_URL, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD   as for seed-demo.ts
 * SEED_DEMO_ACCOUNTS   the accounts file seed-demo.ts wrote (default .env.demo.local);
 *                      DEMO_REPORTER_1..3 sign in to make the requests
 * SEED_DRY_RUN=1       sign in, print the plan, change nothing
 *
 * It can run again: rooms are matched by code, closures by reason and time, and
 * bookings by room, start and purpose, so nothing is created twice. A slot that is
 * no longer free is skipped with a note. Passwords and tokens are never printed.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";

type Envelope<T> = { data?: T; error?: { code?: string; message?: string } };

class Session {
  private readonly cookies = new Map<string, string>();
  private csrf?: string;

  constructor(readonly label: string, readonly origin: string) {}

  private absorb(response: Response) {
    for (const header of response.headers.getSetCookie()) {
      const [pair = ""] = header.split(";");
      const separator = pair.indexOf("=");
      if (separator <= 0) continue;
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      if (!value || /max-age=0/i.test(header)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  private async call<T>(method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<T> {
    const headers: Record<string, string> = { accept: "application/json", origin: this.origin, ...extra };
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
    if (body !== undefined) headers["content-type"] = "application/json";
    const response = await fetch(new URL(path, this.origin), {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual", signal: AbortSignal.timeout(30_000),
    });
    this.absorb(response);
    const text = await response.text();
    let envelope: Envelope<T> = {};
    try { envelope = text ? JSON.parse(text) as Envelope<T> : {}; } catch { /* not JSON */ }
    if (!response.ok) {
      const error = new Error(`${method} ${path} sebagai ${this.label}: ${response.status} ${envelope.error?.code ?? ""} ${envelope.error?.message ?? text.slice(0, 120)}`);
      (error as Error & { code?: string }).code = envelope.error?.code;
      throw error;
    }
    return envelope.data as T;
  }

  get<T>(path: string) {
    return this.call<T>("GET", path);
  }

  async signIn(email: string, password: string) {
    await this.call("POST", "/api/v1/auth/login", { email, password });
    this.csrf = undefined;
  }

  async send<T>(path: string, body: unknown, method = "POST"): Promise<T> {
    this.csrf ??= (await this.get<{ csrf_token: string }>("/api/v1/auth/csrf")).csrf_token;
    return this.call<T>(method, path, body, { "x-csrf-token": this.csrf, "idempotency-key": randomUUID() });
  }

  async signOut() {
    if (this.cookies.size) await this.send("/api/v1/auth/logout", {}).catch(() => undefined);
  }
}

// ---------------------------------------------------------------------------
// Campus calendar (WIB) helpers.

const zone = "Asia/Jakarta";
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
const today = dayFormat.format(new Date());
const addDays = (day: string, count: number) => new Date(Date.parse(`${day}T12:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10);
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
const at = (day: string, time: string) => `${day}T${time}:00+07:00`;
/** The n-th working day (Monday to Friday) after today, n = 1 being the next one. */
function workingDay(n: number) {
  let day = today;
  for (let found = 0; found < n;) {
    day = addDays(day, 1);
    if (weekday(day) >= 1 && weekday(day) <= 5) found += 1;
  }
  return day;
}
/** The first given weekday (0 Sunday … 6 Saturday) at least `after` days from today. */
function nextWeekday(target: number, after = 2) {
  let day = addDays(today, after);
  while (weekday(day) !== target) day = addDays(day, 1);
  return day;
}
const sameInstant = (left: string, right: string) => new Date(left).getTime() === new Date(right).getTime();

// ---------------------------------------------------------------------------
// What to create.

const features = { projector: "83000000-0000-4000-8000-000000000001", cooling: "83000000-0000-4000-8000-000000000002", computers: "83000000-0000-4000-8000-000000000003" };

type RoomPlan = { code: string; building: string; roomCode: string; name: string; type: "ROOM" | "LAB"; capacity: number; min: number; max: number; features: string[]; description: string };
const roomPlans: RoomPlan[] = [
  { code: "BOOK-A-201", building: "A", roomCode: "A-201", name: "Laboratorium Komputer A-201", type: "LAB", capacity: 40, min: 60, max: 240, features: [features.computers, features.projector, features.cooling], description: "40 PC dengan aplikasi perkantoran dan pemrograman (data demo)." },
  { code: "BOOK-B-101", building: "B", roomCode: "B-101", name: "Ruang Rapat B-101", type: "ROOM", capacity: 12, min: 30, max: 180, features: [features.projector, features.cooling], description: "Meja rapat dan layar presentasi untuk diskusi kecil (data demo)." },
  { code: "BOOK-GKU-AULA", building: "GKU", roomCode: "GKU-AULA", name: "Aula GKU", type: "ROOM", capacity: 200, min: 60, max: 480, features: [features.projector, features.cooling], description: "Aula untuk seminar dan acara himpunan, tata suara tersedia (data demo)." },
  { code: "BOOK-TULT-0601", building: "TULT", roomCode: "TULT-0601", name: "Laboratorium Jaringan TULT-0601", type: "LAB", capacity: 30, min: 60, max: 240, features: [features.computers, features.projector], description: "Perangkat router dan switch untuk praktikum jaringan (data demo)." },
];

type ClosurePlan = { code: string; day: string; from: string; to: string; reason: string };
const closurePlans: ClosurePlan[] = [
  { code: "BOOK-GKU-AULA", day: nextWeekday(6, 3), from: "07:00", to: "21:00", reason: "Persiapan dan gladi bersih wisuda" },
  { code: "BOOK-A-201", day: workingDay(3), from: "07:00", to: "12:00", reason: "Ujian praktikum Basis Data" },
];

type BookingPlan = { code: string; day: string; from: string; to: string; reporter: 1 | 2 | 3; people: number; purpose: string; decision: "APPROVE" | "REJECT" | null };
const bookingPlans: BookingPlan[] = [
  // This week and the next: approved bookings fill the schedule.
  { code: "BOOK-GKU-UMUM", day: workingDay(1), from: "09:00", to: "11:00", reporter: 1, people: 25, purpose: "Rapat koordinasi panitia Dies Natalis", decision: "APPROVE" },
  { code: "BOOK-A-201", day: workingDay(1), from: "13:00", to: "16:00", reporter: 2, people: 30, purpose: "Pelatihan dasar Python untuk mahasiswa baru", decision: "APPROVE" },
  { code: "BOOK-B-101", day: workingDay(2), from: "10:00", to: "11:30", reporter: 3, people: 8, purpose: "Bimbingan kelompok tugas akhir", decision: "APPROVE" },
  { code: "BOOK-GKU-AULA", day: workingDay(2), from: "08:00", to: "12:00", reporter: 1, people: 150, purpose: "Seminar nasional Kewirausahaan Digital", decision: "APPROVE" },
  { code: "BOOK-TULT-0601", day: workingDay(2), from: "13:00", to: "15:00", reporter: 2, people: 20, purpose: "Praktikum tambahan konfigurasi VLAN", decision: "APPROVE" },
  { code: "BOOK-B-101", day: workingDay(3), from: "13:00", to: "15:00", reporter: 2, people: 10, purpose: "Rapat pengurus Himpunan Mahasiswa Informatika", decision: "APPROVE" },
  { code: "BOOK-GKU-UMUM", day: workingDay(4), from: "13:00", to: "16:00", reporter: 3, people: 40, purpose: "Latihan paduan suara kampus", decision: "APPROVE" },
  { code: "BOOK-A-201", day: workingDay(5), from: "08:00", to: "10:00", reporter: 1, people: 35, purpose: "Kuis daring mata kuliah Algoritma", decision: "APPROVE" },
  { code: "BOOK-TULT-UMUM", day: workingDay(5), from: "14:00", to: "16:00", reporter: 3, people: 15, purpose: "Diskusi tim lomba hackathon", decision: "APPROVE" },
  { code: "BOOK-GKU-AULA", day: workingDay(6), from: "13:00", to: "17:00", reporter: 2, people: 120, purpose: "Sosialisasi program magang kampus", decision: "APPROVE" },
  // One the Admin turned down, to show the reason in the history.
  { code: "BOOK-B-101", day: workingDay(4), from: "08:00", to: "10:00", reporter: 1, people: 12, purpose: "Rapat pengurus angkatan 2025", decision: "REJECT" },
  // Waiting for the Admin: approve or reject them during the demo.
  { code: "BOOK-GKU-UMUM", day: workingDay(6), from: "09:00", to: "11:00", reporter: 2, people: 30, purpose: "Latihan presentasi lomba debat", decision: null },
  { code: "BOOK-A-201", day: workingDay(7), from: "13:00", to: "15:00", reporter: 3, people: 28, purpose: "Workshop desain UI dengan Figma", decision: null },
  { code: "BOOK-GKU-AULA", day: workingDay(8), from: "09:00", to: "12:00", reporter: 1, people: 180, purpose: "Kuliah umum tamu industri", decision: null },
];
const rejectReason = "Ruang Rapat B-101 dipakai rapat pimpinan fakultas pada jam tersebut. Silakan ajukan pukul 13.00 atau di Ruang Kegiatan GKU.";

// ---------------------------------------------------------------------------

type Resource = { id: string; code: string; name: string; capacity: number; room_id?: string; available?: boolean | null; unavailable_reason?: string | null };
type Room = { id: string; code: string; name: string; building_id: string; is_active?: boolean };
type Building = { id: string; code: string; name: string };
type Booking = { id: string; purpose: string; starts_at: string; status: string; resource_code: string; version: number };

function settings() {
  const missing = ["SEED_BASE_URL", "SEED_ADMIN_EMAIL", "SEED_ADMIN_PASSWORD"].filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Belum diisi: ${missing.join(", ")}.`);
  const origin = new URL(process.env.SEED_BASE_URL!).origin;
  if (origin.startsWith("http://") && !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(origin)) throw new Error("Gunakan https kecuali untuk localhost.");
  const accounts = parseEnv(readFileSync(resolve(process.env.SEED_DEMO_ACCOUNTS ?? ".env.demo.local"), "utf8"));
  const reporters = ([1, 2, 3] as const).map((index) => {
    const email = accounts[`DEMO_REPORTER_${index}_EMAIL`];
    const password = accounts[`DEMO_REPORTER_${index}_PASSWORD`];
    if (!email || !password) throw new Error(`DEMO_REPORTER_${index} tidak ada di file akun demo.`);
    return { index, email, password, name: accounts[`DEMO_REPORTER_${index}_NAME`] ?? `Pelapor ${index}` };
  });
  return { origin, dryRun: process.env.SEED_DRY_RUN === "1", reporters };
}

async function allBookings(admin: Session) {
  const found: Booking[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const result = await admin.get<{ items: Booking[]; total: number }>(`/api/v1/bookings?page=${page}&page_size=50`);
    found.push(...result.items);
    if (found.length >= result.total || !result.items.length) break;
  }
  return found;
}

async function main() {
  const config = settings();
  console.log(`Server: ${config.origin}${config.dryRun ? " (uji coba, tidak mengubah apa pun)" : ""}`);
  console.log(`Hari ini (WIB): ${today}`);
  const admin = new Session("Admin", config.origin);
  const sessions: Session[] = [admin];
  try {
    await admin.signIn(process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!);

    // 1. Rooms that can be booked.
    console.log("\n1. Ruang yang dapat dipesan");
    const buildings = (await admin.get<{ items: Building[] }>("/api/v1/reference-data?entity=buildings")).items;
    const rooms = (await admin.get<{ items: Room[] }>("/api/v1/admin/master-data/rooms")).items;
    let resources = (await admin.get<{ items: Resource[] }>("/api/v1/bookable-resources")).items;
    for (const plan of roomPlans) {
      if (resources.some((resource) => resource.code === plan.code)) { console.log(`  = ${plan.name} sudah ada`); continue; }
      const building = buildings.find((candidate) => candidate.code.toUpperCase() === plan.building);
      if (!building) { console.log(`  ! ${plan.name} dilewati: gedung ${plan.building} tidak ada atau nonaktif`); continue; }
      let room = rooms.find((candidate) => candidate.code.toUpperCase() === plan.roomCode);
      if (room && room.is_active === false) { console.log(`  ! ${plan.name} dilewati: ruangan ${plan.roomCode} nonaktif`); continue; }
      const taken = room && resources.find((resource) => resource.room_id === room!.id);
      if (taken) { console.log(`  ! ${plan.name} dilewati: ruangan ${plan.roomCode} sudah dipakai ${taken.name}`); continue; }
      if (config.dryRun) { console.log(`  + ${plan.name}${room ? "" : ` (ruangan ${plan.roomCode} di ${building.name} juga dibuat)`} (akan dibuat)`); continue; }
      if (!room) {
        const created = await admin.send<{ id: string }>("/api/v1/admin/master-data/rooms", { code: plan.roomCode, name: plan.name, building_id: building.id });
        room = { id: created.id, code: plan.roomCode, name: plan.name, building_id: building.id };
        console.log(`  + ruangan ${plan.roomCode} ${plan.name} di ${building.name}`);
      }
      await admin.send("/api/v1/admin/bookable-resources", {
        room_id: room.id, code: plan.code, name: plan.name, resource_type: plan.type, description: plan.description,
        capacity: plan.capacity, min_duration_minutes: plan.min, max_duration_minutes: plan.max, lead_time_minutes: 60, feature_ids: plan.features,
      });
      console.log(`  + ${plan.name}: kapasitas ${plan.capacity}, ${plan.min}–${plan.max} menit, Senin–Sabtu 07.00–21.00`);
    }
    resources = (await admin.get<{ items: Resource[] }>("/api/v1/bookable-resources")).items;
    const byCode = new Map(resources.map((resource) => [resource.code, resource]));

    // 2. Closures, shown on the weekly schedule.
    console.log("\n2. Penutupan jadwal");
    for (const plan of closurePlans) {
      const resource = byCode.get(plan.code);
      if (!resource) { console.log(`  ! ${plan.code} dilewati: ruangnya belum ada`); continue; }
      const schedule = await admin.get<{ slots: Array<{ kind: string; starts_at: string; note: string | null }> }>(`/api/v1/bookable-resources/${resource.id}/schedule?week=${plan.day}`);
      if (schedule.slots.some((slot) => slot.kind === "BLACKOUT" && slot.note === plan.reason && sameInstant(slot.starts_at, at(plan.day, plan.from)))) {
        console.log(`  = ${resource.name} ${plan.day} sudah ditutup`); continue;
      }
      if (config.dryRun) { console.log(`  + ${resource.name} ${plan.day} ${plan.from}–${plan.to}: ${plan.reason} (akan dibuat)`); continue; }
      await admin.send(`/api/v1/admin/bookable-resources/${resource.id}/blackouts`, {
        starts_at: at(plan.day, plan.from), ends_at: at(plan.day, plan.to), reason: plan.reason, resolve_conflicts: false,
      });
      console.log(`  + ${resource.name} ${plan.day} ${plan.from}–${plan.to}: ${plan.reason}`);
    }

    // 3. Bookings by the demo reporters, decided by the Admin where planned.
    console.log("\n3. Booking");
    const existing = await allBookings(admin);
    const reporters = new Map<number, Session>();
    const reporterSession = async (index: 1 | 2 | 3) => {
      if (!reporters.has(index)) {
        const account = config.reporters[index - 1];
        const session = new Session(account.name, config.origin);
        sessions.push(session);
        await session.signIn(account.email, account.password);
        reporters.set(index, session);
      }
      return reporters.get(index)!;
    };
    const counts = { created: 0, skipped: 0, existing: 0 };
    for (const plan of bookingPlans) {
      const resource = byCode.get(plan.code);
      const label = `${plan.day} ${plan.from}–${plan.to} ${resource?.name ?? plan.code}: ${plan.purpose}`;
      if (!resource) { console.log(`  ! ${label} dilewati: ruangnya belum ada`); counts.skipped += 1; continue; }
      const startsAt = at(plan.day, plan.from);
      if (existing.some((booking) => booking.resource_code === resource.code && booking.purpose === plan.purpose && sameInstant(booking.starts_at, startsAt))) {
        console.log(`  = ${label} sudah ada`); counts.existing += 1; continue;
      }
      const query = new URLSearchParams({ starts_at: new Date(startsAt).toISOString(), ends_at: new Date(at(plan.day, plan.to)).toISOString() });
      const listed = (await admin.get<{ items: Resource[] }>(`/api/v1/bookable-resources?${query}`)).items.find((item) => item.id === resource.id);
      if (!listed?.available) { console.log(`  ! ${label} dilewati: tidak tersedia (${listed?.unavailable_reason ?? "tidak diketahui"})`); counts.skipped += 1; continue; }
      const outcome = plan.decision === "APPROVE" ? "disetujui" : plan.decision === "REJECT" ? "ditolak" : "menunggu persetujuan";
      if (config.dryRun) { console.log(`  + ${label} (${outcome}, akan dibuat)`); continue; }
      const reporter = await reporterSession(plan.reporter);
      const booking = await reporter.send<{ id: string; version: number }>("/api/v1/bookings", {
        resource_id: resource.id, purpose: plan.purpose, participant_count: Math.min(plan.people, resource.capacity),
        starts_at: new Date(startsAt).toISOString(), ends_at: new Date(at(plan.day, plan.to)).toISOString(),
      });
      if (plan.decision) {
        await admin.send(`/api/v1/bookings/${booking.id}/decisions`, plan.decision === "APPROVE"
          ? { decision: "APPROVE", expected_version: booking.version, reason: null }
          : { decision: "REJECT", expected_version: booking.version, reason: rejectReason });
      }
      console.log(`  + ${label} (${outcome}, oleh ${config.reporters[plan.reporter - 1].name})`);
      counts.created += 1;
    }
    console.log(`\nSelesai: ${counts.created} booking dibuat, ${counts.existing} sudah ada, ${counts.skipped} dilewati.`);
  } finally {
    for (const session of sessions) await session.signOut();
  }
}

main().catch((error: unknown) => {
  console.error(`\nGagal: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
