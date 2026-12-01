/**
 * Demo data for the room booking and equipment loan services, on top of
 * scripts/seed-demo.ts: many rooms people can book (with their own rules and
 * opening hours), closures, two weeks of bookings, a catalogue of equipment with
 * physical units, and loans in every stage. Everything goes through the public
 * HTTP API as the Admin and the demo reporters, so business rules, notifications
 * and the activity log come out as in real use. All names and purposes are fictional.
 *
 * WARNING: it writes to whatever server SEED_BASE_URL names, production included.
 *
 *   node --env-file=.env.seed.local --import tsx scripts/seed-services-demo.ts
 *
 * SEED_BASE_URL, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD   as for seed-demo.ts
 * SEED_DEMO_ACCOUNTS   the accounts file seed-demo.ts wrote (default .env.demo.local);
 *                      DEMO_REPORTER_1..4 sign in to make the requests
 * SEED_DRY_RUN=1       sign in as the Admin, print the plan, change nothing
 *
 * It can run again, for example the day before a demo:
 * - rooms, equipment types and units are matched by code (a deactivated one is left alone);
 * - planned opening hours are applied while a room still has the default hours;
 * - a closure is skipped while one with the same reason is still to come, or when it
 *   would collide with a booking (it never cancels bookings);
 * - a written-out booking is skipped while one with the same room and purpose is still
 *   to come; the generated fortnight adds bookings for the two weeks from the run day;
 * - a loan is created again only when no loan with that purpose is still in its planned
 *   stage, so expired ones are replaced with fresh dates.
 * A slot or unit that is not free is skipped with a note. It first checks that the
 * server has the endpoints it needs, and stops before writing anything if not. A run
 * signs in at most five times (the login limit is 10 per 15 minutes per address).
 * Passwords and tokens are never printed.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";

type Envelope<T> = { data?: T; error?: { code?: string; message?: string } };

class ApiFailure extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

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
      throw new ApiFailure(response.status, envelope.error?.code ?? "HTTP_ERROR",
        `${method} ${path} sebagai ${this.label}: ${response.status} ${envelope.error?.code ?? ""} ${envelope.error?.message ?? text.slice(0, 120)}`);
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
const iso = (day: string, time: string) => new Date(at(day, time)).toISOString();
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
const hour = 3_600_000;
/** The first full or half hour at least `hours` from now, like a real hand-over time. */
function halfHourFromNow(hours: number) {
  const step = 30 * 60_000;
  return new Date(Math.ceil((Date.now() + hours * hour) / step) * step).toISOString();
}
/**
 * When a loan starting at `from` is due: 16.00 WIB `days` calendar days later, pulled
 * back to the half hour that keeps it within `maxDays`, and at least two hours long.
 */
function dueAt(from: string, days: number, maxDays: number) {
  const start = new Date(from).getTime();
  let due = new Date(at(addDays(dayFormat.format(new Date(start)), days), "16:00")).getTime();
  const limit = start + maxDays * 24 * hour - hour;
  if (due > limit) due = Math.floor(limit / (30 * 60_000)) * 30 * 60_000;
  if (due < start + 2 * hour) due = start + 2 * hour;
  return new Date(due).toISOString();
}

// ---------------------------------------------------------------------------
// Rooms people can book.

const features = { projector: "83000000-0000-4000-8000-000000000001", cooling: "83000000-0000-4000-8000-000000000002", computers: "83000000-0000-4000-8000-000000000003" };
type Hours = Array<{ day_of_week: number; opens_at: string; closes_at: string }>;
const weekdaysOnly = (opens: string, closes: string): Hours => [1, 2, 3, 4, 5].map((day) => ({ day_of_week: day, opens_at: opens, closes_at: closes }));
const mondayToSaturday = (opens: string, closes: string): Hours => [1, 2, 3, 4, 5, 6].map((day) => ({ day_of_week: day, opens_at: opens, closes_at: closes }));

type RoomPlan = {
  code: string; building: string; roomCode: string; name: string; type: "ROOM" | "LAB"; capacity: number;
  min: number; max: number; features: string[]; description: string;
  /** Opening hours other than the default Monday–Saturday 07.00–21.00, set once when the room is created. */
  hours?: Hours; hoursNote?: string;
};
const roomPlans: RoomPlan[] = [
  { code: "BOOK-A-201", building: "A", roomCode: "A-201", name: "Laboratorium Komputer A-201", type: "LAB", capacity: 40, min: 60, max: 240, features: [features.computers, features.projector, features.cooling], description: "40 PC dengan aplikasi perkantoran dan pemrograman (data demo)." },
  { code: "BOOK-A-202", building: "A", roomCode: "A-202", name: "Laboratorium Komputer A-202", type: "LAB", capacity: 36, min: 60, max: 240, features: [features.computers, features.projector, features.cooling], description: "36 PC untuk praktikum basis data dan jaringan (data demo).", hours: weekdaysOnly("07:00", "18:00"), hoursNote: "Senin–Jumat 07.00–18.00" },
  { code: "BOOK-A-301", building: "A", roomCode: "A-301", name: "Ruang Seminar A-301", type: "ROOM", capacity: 80, min: 60, max: 300, features: [features.projector, features.cooling], description: "Ruang seminar dengan kursi teater dan tata suara (data demo)." },
  { code: "BOOK-B-101", building: "B", roomCode: "B-101", name: "Ruang Rapat B-101", type: "ROOM", capacity: 12, min: 30, max: 180, features: [features.projector, features.cooling], description: "Meja rapat dan layar presentasi untuk diskusi kecil (data demo)." },
  { code: "BOOK-B-102", building: "B", roomCode: "B-102", name: "Ruang Rapat B-102", type: "ROOM", capacity: 8, min: 30, max: 120, features: [features.cooling], description: "Ruang rapat kecil dengan papan tulis (data demo)." },
  { code: "BOOK-B-303", building: "B", roomCode: "B-303", name: "Studio Multimedia B-303", type: "LAB", capacity: 20, min: 60, max: 240, features: [features.computers, features.cooling], description: "Studio rekaman, green screen, dan PC penyuntingan video (data demo).", hours: weekdaysOnly("08:00", "17:00"), hoursNote: "Senin–Jumat 08.00–17.00" },
  { code: "BOOK-C-201", building: "C", roomCode: "C-201", name: "Ruang Kelas C-201", type: "ROOM", capacity: 45, min: 60, max: 240, features: [features.projector, features.cooling], description: "Ruang kelas reguler yang dapat dipinjam di luar jadwal kuliah (data demo)." },
  { code: "BOOK-D-201", building: "D", roomCode: "D-201", name: "Laboratorium Elektronika D-201", type: "LAB", capacity: 24, min: 60, max: 240, features: [features.computers, features.projector], description: "Osiloskop, solder, dan catu daya untuk praktikum (data demo).", hours: weekdaysOnly("07:30", "16:30"), hoursNote: "Senin–Jumat 07.30–16.30" },
  { code: "BOOK-E-DISKUSI-1", building: "E", roomCode: "E-DISKUSI-1", name: "Ruang Diskusi Perpustakaan 1", type: "ROOM", capacity: 6, min: 30, max: 120, features: [features.cooling], description: "Ruang diskusi kelompok kecil di perpustakaan (data demo).", hours: weekdaysOnly("08:00", "16:00"), hoursNote: "Senin–Jumat 08.00–16.00" },
  { code: "BOOK-E-DISKUSI-2", building: "E", roomCode: "E-DISKUSI-2", name: "Ruang Diskusi Perpustakaan 2", type: "ROOM", capacity: 8, min: 30, max: 120, features: [features.cooling, features.projector], description: "Ruang diskusi dengan layar presentasi di perpustakaan (data demo).", hours: weekdaysOnly("08:00", "16:00"), hoursNote: "Senin–Jumat 08.00–16.00" },
  { code: "BOOK-GKU-AULA", building: "GKU", roomCode: "GKU-AULA", name: "Aula GKU", type: "ROOM", capacity: 200, min: 60, max: 480, features: [features.projector, features.cooling], description: "Aula untuk seminar dan acara himpunan, tata suara tersedia (data demo)." },
  { code: "BOOK-GKU-401", building: "GKU", roomCode: "GKU-401", name: "Ruang Kuliah GKU-401", type: "ROOM", capacity: 60, min: 60, max: 240, features: [features.projector, features.cooling], description: "Ruang kuliah besar untuk kegiatan kelas gabungan (data demo)." },
  { code: "BOOK-GKU-TEATER", building: "GKU", roomCode: "GKU-TEATER", name: "Teater Terbuka GKU", type: "ROOM", capacity: 300, min: 120, max: 480, features: [features.projector], description: "Panggung semi-terbuka untuk pentas seni dan wisuda jurusan (data demo).", hours: mondayToSaturday("08:00", "22:00"), hoursNote: "Senin–Sabtu 08.00–22.00" },
  { code: "BOOK-TULT-0601", building: "TULT", roomCode: "TULT-0601", name: "Laboratorium Jaringan TULT-0601", type: "LAB", capacity: 30, min: 60, max: 240, features: [features.computers, features.projector], description: "Perangkat router dan switch untuk praktikum jaringan (data demo)." },
  { code: "BOOK-TULT-0703", building: "TULT", roomCode: "TULT-0703", name: "Laboratorium IoT TULT-0703", type: "LAB", capacity: 25, min: 60, max: 240, features: [features.computers, features.cooling], description: "Mikrokontroler, sensor, dan printer 3D (data demo).", hours: weekdaysOnly("08:00", "18:00"), hoursNote: "Senin–Jumat 08.00–18.00" },
  { code: "BOOK-TULT-0101", building: "TULT", roomCode: "TULT-0101", name: "Ruang Co-working TULT-0101", type: "ROOM", capacity: 30, min: 30, max: 240, features: [features.cooling, features.projector], description: "Meja kerja bersama dan colokan di setiap meja (data demo)." },
];

type ClosurePlan = { code: string; day: string; from: string; to: string; reason: string };
const closurePlans: ClosurePlan[] = [
  { code: "BOOK-GKU-AULA", day: nextWeekday(6, 3), from: "07:00", to: "21:00", reason: "Persiapan dan gladi bersih wisuda" },
  { code: "BOOK-A-201", day: workingDay(3), from: "07:00", to: "12:00", reason: "Ujian praktikum Basis Data" },
  { code: "BOOK-GKU-TEATER", day: workingDay(4), from: "08:00", to: "22:00", reason: "Pemasangan tata panggung dan tata cahaya" },
  { code: "BOOK-TULT-0703", day: workingDay(6), from: "08:00", to: "13:00", reason: "Kalibrasi perangkat dan inventarisasi laboratorium" },
  { code: "BOOK-A-301", day: workingDay(8), from: "13:00", to: "17:00", reason: "Rapat senat fakultas" },
];

// ---------------------------------------------------------------------------
// Bookings: a few written out, then a fortnight of ordinary use generated from a pattern.

type BookingPlan = { code: string; day: string; from: string; to: string; reporter: 1 | 2 | 3 | 4; people: number; purpose: string; decision: "APPROVE" | "REJECT" | null; reason?: string };
const explicitBookings: BookingPlan[] = [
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
  { code: "BOOK-B-101", day: workingDay(4), from: "08:00", to: "10:00", reporter: 1, people: 12, purpose: "Rapat pengurus angkatan 2025", decision: "REJECT", reason: "Ruang Rapat B-101 dipakai rapat pimpinan fakultas pada jam tersebut. Silakan ajukan pukul 13.00 atau di Ruang Kegiatan GKU." },
  { code: "BOOK-GKU-UMUM", day: workingDay(6), from: "09:00", to: "11:00", reporter: 2, people: 30, purpose: "Latihan presentasi lomba debat", decision: null },
  { code: "BOOK-A-201", day: workingDay(7), from: "13:00", to: "15:00", reporter: 3, people: 28, purpose: "Workshop desain UI dengan Figma", decision: null },
  { code: "BOOK-GKU-AULA", day: workingDay(8), from: "09:00", to: "12:00", reporter: 1, people: 180, purpose: "Kuliah umum tamu industri", decision: null },
];

/** Kinds of room, so each generated purpose lands in a room that fits it. */
type RoomKind = "lab" | "meeting" | "class" | "hall";
function roomKind(resource: { code: string; capacity: number }): RoomKind {
  const plan = roomPlans.find((item) => item.code === resource.code);
  if (plan?.type === "LAB") return "lab";
  if (resource.capacity <= 12) return "meeting";
  if (resource.capacity >= 80) return "hall";
  return "class";
}
const purposes: Record<RoomKind, Array<{ text: string; people: number }>> = {
  lab: [
    { text: "Praktikum susulan Sistem Digital", people: 22 }, { text: "Pelatihan dasar jaringan Cisco", people: 24 },
    { text: "Pelatihan Microsoft Excel untuk staf", people: 18 }, { text: "Pembinaan tim robotik", people: 12 },
    { text: "Ujian kompetensi aplikasi perkantoran", people: 30 }, { text: "Rekaman video profil jurusan", people: 8 },
  ],
  meeting: [
    { text: "Rapat redaksi majalah kampus", people: 7 }, { text: "Rapat koordinasi asisten praktikum", people: 8 },
    { text: "Simulasi wawancara kerja", people: 4 }, { text: "Diskusi buku klub literasi", people: 6 },
    { text: "Rapat evaluasi UKM Fotografi", people: 8 }, { text: "Mentoring calon peserta Gemastik", people: 5 },
  ],
  class: [
    { text: "Kelas pengganti Statistika Dasar", people: 35 }, { text: "Kelas tambahan Kalkulus II", people: 30 },
    { text: "Sesi belajar bersama menjelang UAS", people: 25 }, { text: "Workshop penulisan karya ilmiah", people: 28 },
    { text: "Latihan presentasi proposal PKM", people: 15 }, { text: "Latihan debat bahasa Indonesia", people: 20 },
  ],
  hall: [
    { text: "Seminar karier bidang data science", people: 120 }, { text: "Bedah kurikulum bersama alumni", people: 90 },
    { text: "Latihan tari tradisional UKM Seni", people: 40 }, { text: "Rapat panitia ospek jurusan", people: 60 },
    { text: "Penyuluhan keselamatan laboratorium", people: 80 }, { text: "Gladi bersih lomba paduan suara", people: 70 },
  ],
};
const kindOrder: RoomKind[] = ["class", "lab", "meeting", "hall"];
const slots = [["08:00", "10:00"], ["10:00", "12:00"], ["13:00", "15:00"], ["15:00", "17:00"]] as const;
/**
 * Four bookings a working day for ten working days from the run day: one per kind of
 * room, rotating through the rooms of that kind. Every ninth waits for the Admin and a
 * few are turned down, so the queue and the history both have something to show.
 */
function generatedBookings(resources: Array<{ code: string; capacity: number }>): BookingPlan[] {
  const byKind = new Map<RoomKind, Array<{ code: string; capacity: number }>>();
  for (const resource of [...resources].sort((left, right) => left.code.localeCompare(right.code))) {
    const kind = roomKind(resource);
    byKind.set(kind, [...(byKind.get(kind) ?? []), resource]);
  }
  const plans: BookingPlan[] = [];
  const used = new Map<RoomKind, number>();
  for (let day = 1; day <= 10; day += 1) {
    for (let index = 0; index < 4; index += 1) {
      const kind = kindOrder[(day + index) % kindOrder.length];
      const rooms = byKind.get(kind);
      if (!rooms?.length) continue;
      const turn = used.get(kind) ?? 0;
      used.set(kind, turn + 1);
      const room = rooms[turn % rooms.length];
      const purpose = purposes[kind][turn % purposes[kind].length];
      const serial = (day - 1) * 4 + index;
      const [from, to] = slots[(day * 3 + index) % slots.length];
      const decision = serial % 9 === 4 ? null : serial % 13 === 7 ? "REJECT" : "APPROVE";
      plans.push({
        code: room.code, day: workingDay(day), from, to,
        reporter: ((serial % 4) + 1) as 1 | 2 | 3 | 4,
        people: Math.min(purpose.people, room.capacity),
        purpose: purpose.text,
        decision,
        reason: decision === "REJECT" ? "Ruang ini sudah dialokasikan untuk kegiatan prodi pada waktu tersebut. Silakan pilih ruang atau jam lain." : undefined,
      });
    }
  }
  return plans;
}

// ---------------------------------------------------------------------------
// Equipment: types, physical units, and loans in every stage.

type TypePlan = { code: string; name: string; category: string; maxDays: number; description: string; prefix: string; units: number; unitName: string };
const typePlans: TypePlan[] = [
  { code: "KAMERA_DSLR", name: "Kamera DSLR", category: "ELEKTRIKAL", maxDays: 3, description: "Kamera DSLR dengan lensa kit 18–55 mm, baterai cadangan, dan kartu memori (data demo).", prefix: "CAM-D", units: 4, unitName: "Kamera DSLR" },
  { code: "MIKROFON_NIRKABEL", name: "Mikrofon Nirkabel", category: "ELEKTRIKAL", maxDays: 2, description: "Sepasang mikrofon genggam nirkabel dengan penerima (data demo).", prefix: "MIC-D", units: 6, unitName: "Mikrofon Nirkabel" },
  { code: "SPEAKER_PORTABEL", name: "Speaker Portabel", category: "ELEKTRIKAL", maxDays: 2, description: "Speaker aktif 15 inci dengan baterai, untuk acara di luar ruang (data demo).", prefix: "SPK-D", units: 4, unitName: "Speaker Portabel" },
  { code: "POINTER_PRESENTASI", name: "Pointer Presentasi", category: "ELEKTRIKAL", maxDays: 7, description: "Pointer laser dengan pengatur slide nirkabel (data demo).", prefix: "PTR-D", units: 8, unitName: "Pointer Presentasi" },
  { code: "TRIPOD_KAMERA", name: "Tripod Kamera", category: "MEKANIKAL", maxDays: 3, description: "Tripod aluminium tinggi 170 cm dengan kepala video (data demo).", prefix: "TRP-D", units: 5, unitName: "Tripod Kamera" },
  { code: "ADAPTOR_HDMI", name: "Adaptor USB-C ke HDMI", category: "ELEKTRIKAL", maxDays: 7, description: "Adaptor multiport USB-C ke HDMI, USB-A, dan pengisian daya (data demo).", prefix: "ADP-D", units: 10, unitName: "Adaptor USB-C HDMI" },
  { code: "TABLET_GAMBAR", name: "Tablet Gambar Digital", category: "ELEKTRIKAL", maxDays: 7, description: "Tablet gambar dengan pena tekan untuk kelas desain (data demo).", prefix: "TAB-D", units: 4, unitName: "Tablet Gambar" },
  { code: "KAMERA_DOKUMEN", name: "Kamera Dokumen", category: "ELEKTRIKAL", maxDays: 3, description: "Visualizer untuk menampilkan dokumen dan benda kecil ke proyektor (data demo).", prefix: "VIS-D", units: 3, unitName: "Kamera Dokumen" },
];
/** Extra units for the types every deployment starts with. */
const extraUnits = [
  { typeCode: "PROYEKTOR_PORTABEL", prefix: "PRJ-D", units: 4, unitName: "Proyektor Portabel" },
  { typeCode: "LAPTOP", prefix: "LTP-D", units: 6, unitName: "Laptop Pembelajaran" },
];
const homeRooms = ["A-101", "B-202", "GKU-UMUM", "TULT-UMUM", "E-UMUM", "C-UMUM", "D-UMUM"];
const conditions = ["GOOD", "EXCELLENT", "GOOD", "FAIR", "GOOD"] as const;
/** One unit shown in maintenance, so the inventory has every state. */
const maintenanceUnit = "SPK-D04";

type LoanStage = "PENDING" | "APPROVED" | "ON_LOAN" | "RETURNED" | "REJECTED";
/** `days`: calendar days from the start to the due date (16.00 WIB), kept within the shortest limit of its items. */
type LoanPlan = {
  reporter: 1 | 2 | 3 | 4; purpose: string; from: string; days: number; items: Array<{ type: string; quantity: number }>;
  stage: LoanStage; reason?: string;
};
const loanPlans: LoanPlan[] = [
  { reporter: 4, purpose: "Acara bedah buku Himpunan Mahasiswa Sastra", from: iso(workingDay(3), "08:00"), days: 1, items: [{ type: "MIKROFON_NIRKABEL", quantity: 2 }, { type: "SPEAKER_PORTABEL", quantity: 1 }], stage: "PENDING" },
  { reporter: 3, purpose: "Dokumentasi lomba futsal antar jurusan", from: iso(workingDay(5), "07:00"), days: 1, items: [{ type: "KAMERA_DSLR", quantity: 1 }, { type: "TRIPOD_KAMERA", quantity: 1 }], stage: "PENDING" },
  { reporter: 2, purpose: "Sidang proposal tugas akhir kelompok 3", from: iso(workingDay(2), "08:00"), days: 1, items: [{ type: "POINTER_PRESENTASI", quantity: 2 }, { type: "ADAPTOR_HDMI", quantity: 2 }], stage: "APPROVED" },
  { reporter: 1, purpose: "Kelas ilustrasi digital pertemuan 5", from: halfHourFromNow(1), days: 1, items: [{ type: "TABLET_GAMBAR", quantity: 2 }], stage: "ON_LOAN" },
  { reporter: 3, purpose: "Presentasi produk Inkubator Bisnis", from: halfHourFromNow(1), days: 2, items: [{ type: "KAMERA_DOKUMEN", quantity: 1 }, { type: "PROYEKTOR_PORTABEL", quantity: 1 }], stage: "ON_LOAN" },
  // Its history is compressed: lent and returned within the run, to show a finished loan.
  { reporter: 2, purpose: "Pelatihan public speaking BEM", from: halfHourFromNow(1), days: 0, items: [{ type: "MIKROFON_NIRKABEL", quantity: 2 }], stage: "RETURNED" },
  { reporter: 4, purpose: "Pentas musik akustik di taman kampus", from: iso(workingDay(4), "15:00"), days: 1, items: [{ type: "SPEAKER_PORTABEL", quantity: 4 }], stage: "REJECTED", reason: "Satu speaker sedang dirawat sehingga hanya tersedia 3 unit. Ajukan ulang dengan 3 speaker atau pada minggu berikutnya." },
];
/** The loan statuses that mean a plan is already in place; anything else (expired, cancelled) is made again. */
const stageStatuses: Record<LoanStage, string[]> = {
  PENDING: ["PENDING_APPROVAL"], APPROVED: ["APPROVED"], ON_LOAN: ["ON_LOAN"], RETURNED: ["RETURNED", "RETURNED_WITH_ISSUE"], REJECTED: ["REJECTED"],
};

// ---------------------------------------------------------------------------

type Resource = { id: string; code: string; name: string; capacity: number; room_id?: string; available?: boolean | null; unavailable_reason?: string | null };
type Room = { id: string; code: string; name: string; building_id: string; is_active?: boolean };
type Building = { id: string; code: string; name: string };
type Booking = { id: string; purpose: string; starts_at: string; status: string; resource_code: string; version: number };
type EquipmentType = { id: string; code: string; name: string; available_count: number; max_loan_days: number };
type Asset = { id: string; asset_code: string; status: string; condition: string; equipment_type_id: string; is_active: boolean };
type Category = { id: string; code: string };
type Loan = { id: string; purpose: string; status: string };

function settings() {
  const missing = ["SEED_BASE_URL", "SEED_ADMIN_EMAIL", "SEED_ADMIN_PASSWORD"].filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Belum diisi: ${missing.join(", ")}.`);
  const origin = new URL(process.env.SEED_BASE_URL!).origin;
  if (origin.startsWith("http://") && !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(origin)) throw new Error("Gunakan https kecuali untuk localhost.");
  const accounts = parseEnv(readFileSync(resolve(process.env.SEED_DEMO_ACCOUNTS ?? ".env.demo.local"), "utf8"));
  const reporters = ([1, 2, 3, 4] as const).map((index) => {
    const email = accounts[`DEMO_REPORTER_${index}_EMAIL`];
    const password = accounts[`DEMO_REPORTER_${index}_PASSWORD`];
    if (!email || !password) throw new Error(`DEMO_REPORTER_${index} tidak ada di file akun demo.`);
    return { index, email, password, name: accounts[`DEMO_REPORTER_${index}_NAME`] ?? `Pelapor ${index}` };
  });
  return { origin, dryRun: process.env.SEED_DRY_RUN === "1", reporters };
}

async function pages<T>(session: Session, path: string) {
  const found: T[] = [];
  for (let page = 1; page <= 40; page += 1) {
    const result = await session.get<{ items: T[]; total: number }>(`${path}${path.includes("?") ? "&" : "?"}page=${page}&page_size=50`);
    found.push(...result.items);
    if (found.length >= result.total || !result.items.length) break;
  }
  return found;
}

async function main() {
  const config = settings();
  const dry = config.dryRun;
  console.log(`Server: ${config.origin}${dry ? " (uji coba, tidak mengubah apa pun)" : ""}`);
  console.log(`Hari ini (WIB): ${today}`);
  const admin = new Session("Admin", config.origin);
  const sessions: Session[] = [admin];
  const reporters = new Map<number, Session>();
  const reporterSession = async (index: 1 | 2 | 3 | 4) => {
    if (!reporters.has(index)) {
      const account = config.reporters[index - 1];
      const session = new Session(account.name, config.origin);
      sessions.push(session);
      await session.signIn(account.email, account.password);
      reporters.set(index, session);
    }
    return reporters.get(index)!;
  };
  const nameOf = (index: number) => config.reporters[index - 1].name;
  const tally = { rooms: 0, hours: 0, closures: 0, bookings: 0, types: 0, units: 0, loans: 0, skipped: 0 };
  const skip = (message: string) => { console.log(`  ! ${message}`); tally.skipped += 1; };
  /** A 409 from a create call: the code exists already, for example on a deactivated item. */
  const conflict = (error: unknown) => error instanceof ApiFailure && error.status === 409;
  const when = (value: string) => new Date(value).toLocaleString("id-ID", { timeZone: zone, dateStyle: "medium", timeStyle: "short" });
  try {
    await admin.signIn(process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!);
    // Stop before writing anything when the server is older than this script.
    for (const path of ["/api/v1/equipment-types", "/api/v1/admin/equipment-assets"]) {
      try {
        await admin.get(path);
      } catch (error) {
        if (error instanceof ApiFailure && (error.status === 404 || error.status === 405)) {
          throw new Error(`Server belum memiliki ${path}. Deploy versi aplikasi terbaru dulu, lalu jalankan lagi.`);
        }
        throw error;
      }
    }
    const buildings = (await admin.get<{ items: Building[] }>("/api/v1/reference-data?entity=buildings")).items;
    const rooms = (await admin.get<{ items: Room[] }>("/api/v1/admin/master-data/rooms")).items;

    // 1. Rooms that can be booked, with their own opening hours.
    console.log("\n1. Ruang yang dapat dipesan");
    let resources = (await admin.get<{ items: Resource[] }>("/api/v1/bookable-resources")).items;
    const planned: Resource[] = [];
    type Detail = {
      resource: Record<string, unknown> & { revision: string };
      hours: Array<{ day_of_week: number; opens_at: string; closes_at: string; is_active: boolean }>;
      features: Array<{ id: string; selected: boolean }>;
      blackouts: Array<{ reason: string; ends_at: string }>;
    };
    /** Puts a plan's hours on a room that still has the creation default (Monday–Saturday 07.00–21.00). */
    const applyHours = async (resourceId: string, plan: RoomPlan) => {
      if (!plan.hours) return false;
      const detail = await admin.get<Detail>(`/api/v1/admin/bookable-resources/${resourceId}`);
      const active = detail.hours.filter((rule) => rule.is_active);
      const isDefault = active.length === 6
        && active.every((rule) => rule.day_of_week >= 1 && rule.day_of_week <= 6 && rule.opens_at === "07:00" && rule.closes_at === "21:00");
      if (!isDefault) return false;
      const current = detail.resource;
      await admin.send(`/api/v1/admin/bookable-resources/${resourceId}/policy`, {
        expected_revision: current.revision, name: String(current.name), resource_type: String(current.resource_type),
        description: current.description ?? null, capacity: Number(current.capacity),
        min_duration_minutes: Number(current.min_duration_minutes), max_duration_minutes: Number(current.max_duration_minutes),
        lead_time_minutes: Number(current.lead_time_minutes), cancellation_cutoff_minutes: Number(current.cancellation_cutoff_minutes),
        check_in_before_minutes: Number(current.check_in_before_minutes), check_in_after_minutes: Number(current.check_in_after_minutes),
        feature_ids: detail.features.filter((feature) => feature.selected).map((feature) => feature.id), hours: plan.hours,
        reason: "Jam operasional ruang sesuai pengelola (data demo)",
      }, "PUT");
      return true;
    };
    for (const plan of roomPlans) {
      const summary = `kapasitas ${plan.capacity}, ${plan.min}–${plan.max} menit, ${plan.hoursNote ?? "Senin–Sabtu 07.00–21.00"}`;
      const existing = resources.find((resource) => resource.code === plan.code);
      if (existing) {
        if (!dry && await applyHours(existing.id, plan)) {
          console.log(`  + ${plan.name}: jam operasional diatur ${plan.hoursNote}`);
          tally.hours += 1;
        } else {
          console.log(`  = ${plan.name} sudah ada`);
        }
        continue;
      }
      const building = buildings.find((candidate) => candidate.code.toUpperCase() === plan.building);
      if (!building) { skip(`${plan.name} dilewati: gedung ${plan.building} tidak ada atau nonaktif`); continue; }
      let room = rooms.find((candidate) => candidate.code.toUpperCase() === plan.roomCode);
      if (room && room.is_active === false) { skip(`${plan.name} dilewati: ruangan ${plan.roomCode} nonaktif`); continue; }
      const taken = room && resources.find((resource) => resource.room_id === room!.id);
      if (taken) { skip(`${plan.name} dilewati: ruangan ${plan.roomCode} sudah dipakai ${taken.name}`); continue; }
      if (dry) {
        console.log(`  + ${plan.name}: ${summary}${room ? "" : ` (ruangan ${plan.roomCode} juga dibuat)`}`);
        planned.push({ id: `planned:${plan.code}`, code: plan.code, name: plan.name, capacity: plan.capacity });
        tally.rooms += 1;
        continue;
      }
      try {
        if (!room) {
          const created = await admin.send<{ id: string }>("/api/v1/admin/master-data/rooms", { code: plan.roomCode, name: plan.name, building_id: building.id });
          room = { id: created.id, code: plan.roomCode, name: plan.name, building_id: building.id };
          rooms.push(room);
        }
        const resource = await admin.send<{ id: string }>("/api/v1/admin/bookable-resources", {
          room_id: room.id, code: plan.code, name: plan.name, resource_type: plan.type, description: plan.description,
          capacity: plan.capacity, min_duration_minutes: plan.min, max_duration_minutes: plan.max, lead_time_minutes: 60, feature_ids: plan.features,
        });
        await applyHours(resource.id, plan);
      } catch (error) {
        if (conflict(error)) { skip(`${plan.name} dilewati: kodenya sudah ada (mungkin nonaktif)`); continue; }
        throw error;
      }
      console.log(`  + ${plan.name}: ${summary}`);
      tally.rooms += 1;
    }
    resources = [...(await admin.get<{ items: Resource[] }>("/api/v1/bookable-resources")).items, ...planned];
    const byCode = new Map(resources.map((resource) => [resource.code, resource]));

    // 2. Closures, shown on the weekly schedule. Never cancels bookings.
    console.log("\n2. Penutupan jadwal");
    for (const plan of closurePlans) {
      const resource = byCode.get(plan.code);
      const label = `${resource?.name ?? plan.code} ${plan.day} ${plan.from}–${plan.to}: ${plan.reason}`;
      if (!resource) { skip(`${label} dilewati: ruangnya tidak ada`); continue; }
      if (resource.id.startsWith("planned:")) { console.log(`  + ${label}`); tally.closures += 1; continue; }
      const detail = await admin.get<Detail>(`/api/v1/admin/bookable-resources/${resource.id}`);
      if (detail.blackouts.some((blackout) => blackout.reason === plan.reason && new Date(blackout.ends_at).getTime() > Date.now())) {
        console.log(`  = ${resource.name}: penutupan "${plan.reason}" sudah dijadwalkan`);
        continue;
      }
      if (!dry) {
        try {
          await admin.send(`/api/v1/admin/bookable-resources/${resource.id}/blackouts`, {
            starts_at: at(plan.day, plan.from), ends_at: at(plan.day, plan.to), reason: plan.reason, resolve_conflicts: false,
          });
        } catch (error) {
          if (error instanceof ApiFailure && error.code === "BLACKOUT_CONFLICT") { skip(`${label} dilewati: bentrok dengan booking yang sudah ada`); continue; }
          throw error;
        }
      }
      console.log(`  + ${label}`);
      tally.closures += 1;
    }

    // 3. Bookings by the demo reporters, decided by the Admin where planned.
    console.log("\n3. Booking");
    const existingBookings = await pages<Booking>(admin, "/api/v1/bookings");
    const live = ["PENDING_APPROVAL", "APPROVED", "CHECKED_IN"];
    /** Still to come in the state the plan leaves it: waiting or approved, or turned down for a REJECT plan. */
    const upcoming = (booking: Booking, plan: BookingPlan) =>
      (plan.decision === "REJECT" ? booking.status === "REJECTED" : live.includes(booking.status))
      && new Date(booking.starts_at).getTime() > Date.now();
    const explicitPurposes = new Set(explicitBookings.map((plan) => plan.purpose));
    /** Slots planned in this run, so a dry run reports the same collisions a real run would meet. */
    const takenSlots: Array<{ code: string; start: number; end: number }> = [];
    for (const plan of [...explicitBookings, ...generatedBookings(resources)]) {
      const resource = byCode.get(plan.code);
      if (!resource) { tally.skipped += 1; continue; }
      const label = `${plan.day} ${plan.from}–${plan.to} ${resource.name}: ${plan.purpose}`;
      const startsAt = at(plan.day, plan.from);
      const sameRoomAndPurpose = (booking: Booking) => booking.resource_code === resource.code && booking.purpose === plan.purpose;
      // A written-out booking stays one booking; a generated one is keyed by its date as well.
      const exists = explicitPurposes.has(plan.purpose)
        ? existingBookings.some((booking) => sameRoomAndPurpose(booking) && upcoming(booking, plan))
        : existingBookings.some((booking) => sameRoomAndPurpose(booking) && sameInstant(booking.starts_at, startsAt));
      const start = new Date(startsAt).getTime();
      const end = new Date(at(plan.day, plan.to)).getTime();
      // An existing plan still holds its slot, so a rerun meets the same collisions as the first run.
      if (exists) {
        if (plan.decision !== "REJECT") takenSlots.push({ code: resource.code, start, end });
        continue;
      }
      if (takenSlots.some((slot) => slot.code === resource.code && slot.start < end && start < slot.end)) {
        skip(`${label} dilewati: bentrok dengan rencana lain`);
        continue;
      }
      if (!resource.id.startsWith("planned:")) {
        const query = new URLSearchParams({ starts_at: iso(plan.day, plan.from), ends_at: iso(plan.day, plan.to) });
        const listed = (await admin.get<{ items: Resource[] }>(`/api/v1/bookable-resources?${query}`)).items.find((item) => item.id === resource.id);
        if (!listed?.available) { skip(`${label} dilewati: ${listed?.unavailable_reason ?? "tidak tersedia"}`); continue; }
      }
      const outcome = plan.decision === "APPROVE" ? "disetujui" : plan.decision === "REJECT" ? "ditolak" : "menunggu persetujuan";
      if (plan.decision !== "REJECT") takenSlots.push({ code: resource.code, start, end });
      if (!dry) {
        const reporter = await reporterSession(plan.reporter);
        const booking = await reporter.send<{ id: string; version: number }>("/api/v1/bookings", {
          resource_id: resource.id, purpose: plan.purpose, participant_count: Math.min(plan.people, resource.capacity),
          starts_at: iso(plan.day, plan.from), ends_at: iso(plan.day, plan.to),
        });
        if (plan.decision) {
          await admin.send(`/api/v1/bookings/${booking.id}/decisions`, plan.decision === "APPROVE"
            ? { decision: "APPROVE", expected_version: booking.version, reason: null }
            : { decision: "REJECT", expected_version: booking.version, reason: plan.reason ?? "Ruang tidak dapat dipakai pada waktu tersebut." });
        }
      }
      console.log(`  + ${label} (${outcome}, oleh ${nameOf(plan.reporter)})`);
      tally.bookings += 1;
    }

    // 4. Equipment types and their physical units.
    console.log("\n4. Jenis alat dan aset");
    const categories = (await admin.get<{ items: Category[] }>("/api/v1/reference-data?entity=ticket-categories")).items;
    let types = (await admin.get<{ items: EquipmentType[] }>("/api/v1/equipment-types")).items;
    const plannedTypes: EquipmentType[] = [];
    for (const plan of typePlans) {
      if (types.some((type) => type.code === plan.code)) { console.log(`  = jenis ${plan.name} sudah ada`); continue; }
      const category = categories.find((item) => item.code === plan.category);
      if (!category) { skip(`jenis ${plan.name} dilewati: kategori ${plan.category} tidak aktif`); continue; }
      if (dry) {
        plannedTypes.push({ id: `planned:${plan.code}`, code: plan.code, name: plan.name, available_count: plan.units, max_loan_days: plan.maxDays });
      } else {
        try {
          await admin.send("/api/v1/admin/equipment-types", {
            ticket_category_id: category.id, code: plan.code, name: plan.name, description: plan.description, max_loan_days: plan.maxDays,
          });
        } catch (error) {
          if (conflict(error)) { skip(`jenis ${plan.name} dilewati: kodenya sudah ada (mungkin nonaktif)`); continue; }
          throw error;
        }
      }
      console.log(`  + jenis ${plan.name}: maksimal ${plan.maxDays} hari`);
      tally.types += 1;
    }
    types = [...(await admin.get<{ items: EquipmentType[] }>("/api/v1/equipment-types")).items, ...plannedTypes];
    const typeByCode = new Map(types.map((type) => [type.code, type]));
    let assets = (await admin.get<{ items: Asset[] }>("/api/v1/admin/equipment-assets")).items;
    const homeIds = homeRooms
      .map((code) => rooms.find((room) => room.code.toUpperCase() === code && room.is_active !== false)?.id)
      .filter((id): id is string => Boolean(id));
    if (!homeIds.length) throw new Error("Tidak ada ruangan asal aset (A-101, B-202, GKU-UMUM, …). Jalankan seed-demo.ts terlebih dahulu.");
    const unitPlans = [
      ...typePlans.map((plan) => ({ typeCode: plan.code, prefix: plan.prefix, units: plan.units, unitName: plan.unitName })),
      ...extraUnits,
    ];
    let serial = 0;
    for (const plan of unitPlans) {
      const type = typeByCode.get(plan.typeCode);
      const made: string[] = [];
      for (let index = 1; index <= plan.units; index += 1) {
        serial += 1;
        const number = String(index).padStart(2, "0");
        const code = `${plan.prefix}${number}`;
        if (!type || assets.some((asset) => asset.asset_code === code)) continue;
        if (!dry) {
          try {
            await admin.send("/api/v1/admin/equipment-assets", {
              equipment_type_id: type.id, home_room_id: homeIds[serial % homeIds.length], asset_code: code,
              name: `${plan.unitName} ${number}`, condition: conditions[serial % conditions.length],
            });
          } catch (error) {
            if (conflict(error)) { skip(`aset ${code} dilewati: kodenya sudah ada`); continue; }
            throw error;
          }
        }
        made.push(code);
        tally.units += 1;
      }
      if (!type) skip(`unit ${plan.typeCode} dilewati: jenisnya tidak ada`);
      else if (made.length) console.log(`  + ${made.length} unit ${type.name}: ${made.join(", ")}`);
      else console.log(`  = unit ${type.name} sudah ada`);
    }
    assets = (await admin.get<{ items: Asset[] }>("/api/v1/admin/equipment-assets")).items;
    const toService = assets.find((asset) => asset.asset_code === maintenanceUnit);
    if (toService?.status === "AVAILABLE" && !dry) {
      await admin.send(`/api/v1/admin/equipment-assets/${toService.id}/status`, {
        action: "SEND_TO_MAINTENANCE", reason: "Bunyi pecah pada volume tinggi, diperiksa teknisi (data demo)",
      });
      console.log(`  + ${maintenanceUnit} dikirim ke perawatan`);
    } else if (!toService && dry) {
      console.log(`  + ${maintenanceUnit} akan dikirim ke perawatan`);
    }

    // 5. Loans in every stage.
    console.log("\n5. Peminjaman alat");
    const existingLoans = await pages<Loan>(admin, "/api/v1/loans");
    const stageLabels: Record<LoanStage, string> = {
      PENDING: "menunggu persetujuan", APPROVED: "disetujui, belum diserahkan", ON_LOAN: "sedang dipinjam", RETURNED: "sudah dikembalikan", REJECTED: "ditolak",
    };
    for (const plan of loanPlans) {
      const label = `${plan.purpose} (${nameOf(plan.reporter)})`;
      if (existingLoans.some((loan) => loan.purpose === plan.purpose && stageStatuses[plan.stage].includes(loan.status))) {
        console.log(`  = ${label} sudah ${stageLabels[plan.stage]}`);
        continue;
      }
      const items = plan.items.map((item) => ({ ...item, type: typeByCode.get(item.type) }));
      if (items.some((item) => !item.type)) { skip(`${label} dilewati: jenis alatnya tidak ada`); continue; }
      const maxDays = Math.min(...items.map((item) => Number(item.type!.max_loan_days)));
      const due = dueAt(plan.from, plan.days, maxDays);
      const period = `${when(plan.from)} sampai ${when(due)}`;
      if (dry) { console.log(`  + ${label}: ${stageLabels[plan.stage]}, ${period}`); tally.loans += 1; continue; }
      const reporter = await reporterSession(plan.reporter);
      const loan = await reporter.send<{ id: string; version: number }>("/api/v1/loans", {
        purpose: plan.purpose, needed_from: plan.from, due_at: due,
        items: items.map((item) => ({ equipment_type_id: item.type!.id, quantity: item.quantity })),
      });
      let version = loan.version;
      if (plan.stage === "REJECTED") {
        await admin.send(`/api/v1/loans/${loan.id}/decisions`, { decision: "REJECT", expected_version: version, reason: plan.reason ?? "Alat tidak tersedia." });
      } else if (plan.stage !== "PENDING") {
        const detail = await admin.get<{ availableAssets: Array<{ id: string; condition: string; equipment_type_id: string }> }>(`/api/v1/loans/${loan.id}`);
        const chosen: string[] = [];
        for (const item of items) {
          const free = detail.availableAssets
            .filter((asset) => asset.equipment_type_id === item.type!.id && asset.condition !== "DAMAGED")
            .slice(0, item.quantity);
          if (free.length < item.quantity) throw new Error(`Unit ${item.type!.name} yang tersedia kurang untuk "${plan.purpose}".`);
          chosen.push(...free.map((asset) => asset.id));
        }
        const approved = await admin.send<{ version: number }>(`/api/v1/loans/${loan.id}/decisions`, {
          decision: "APPROVE", expected_version: version, asset_ids: chosen, reason: null,
        });
        version = approved.version;
        if (plan.stage === "ON_LOAN" || plan.stage === "RETURNED") {
          version = (await admin.send<{ version: number }>(`/api/v1/loans/${loan.id}/checkout`, { expected_version: version })).version;
        }
        if (plan.stage === "RETURNED") {
          await admin.send(`/api/v1/loans/${loan.id}/return`, {
            expected_version: version, assets: chosen.map((asset_id) => ({ asset_id, condition: "GOOD", notes: "Lengkap dan berfungsi." })),
          });
        }
      }
      console.log(`  + ${label}: ${stageLabels[plan.stage]}, ${period}`);
      tally.loans += 1;
    }

    console.log(`\n${dry ? "Rencana" : "Selesai"}: ${tally.rooms} ruang booking, ${tally.hours} jam operasional diperbarui, ${tally.closures} penutupan, `
      + `${tally.bookings} booking, ${tally.types} jenis alat, ${tally.units} unit aset, ${tally.loans} peminjaman${dry ? " akan dibuat" : " dibuat"}; `
      + `${tally.skipped} dilewati.`);
  } finally {
    for (const session of sessions) await session.signOut();
  }
}

main().catch((error: unknown) => {
  console.error(`\nGagal: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
