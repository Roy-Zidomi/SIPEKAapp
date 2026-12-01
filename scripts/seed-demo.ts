/**
 * Demo data for a nearly empty SIPEKA deployment, created only through the public
 * HTTP API, so business rules, notifications, status history and the activity log
 * come out exactly as if people had used the app. Every person, email address and
 * photo is fictional; the photos are drawn here and captioned "Foto ilustrasi".
 *
 * WARNING: it writes to whatever server SEED_BASE_URL names, production included.
 *
 * Keep the settings in a gitignored env file (.env.seed.local is covered by .env.*.local),
 * not on the command line, where the Admin password would stay in the shell history.
 * The same command works in PowerShell and Git Bash:
 *
 *   node --env-file=.env.seed.local --import tsx scripts/seed-demo.ts
 *
 * Against production, run it first with SEED_DRY_RUN=1 in that file and check that the
 * printed plan fits the production layout: new rooms, report rooms, technician scopes,
 * booking and loan times, and the Supabase key used for photo uploads.
 *
 * SEED_BASE_URL        required: the app origin (plain http only for localhost)
 * SEED_ADMIN_EMAIL     required: an active Administrator account
 * SEED_ADMIN_PASSWORD  required
 * SEED_OUTPUT          file that receives the demo accounts and their passwords
 *                      (default .env.demo.local in the repository, ignored by Git); it is
 *                      created before signing in and must not exist yet
 * SEED_EMAIL_DOMAIN    domain of the demo accounts (default kampus.example); another
 *                      domain lets a local stack be seeded again. Hosted Supabase Auth
 *                      may refuse a domain it cannot validate: then use one you control.
 * SEED_SUPABASE_PUBLISHABLE_KEY
 *                      optional: the project's public publishable key, sent with photo
 *                      uploads as the browser sends it. Otherwise it comes from
 *                      NEXT_PUBLIC_SUPABASE_URL/_PUBLISHABLE_KEY in the environment,
 *                      .env.vercel.local or .env.local, whichever names the Supabase
 *                      project the server uses (read from its Content-Security-Policy).
 * SEED_DRY_RUN=1       sign in, check and print the plan, create nothing
 * SEED_REPORTERS_VIA_ADMIN=1
 *                      create the reporters as the Admin, like the staff, instead of
 *                      through public registration. Hosted Supabase Auth refuses
 *                      sign-up for addresses on reserved domains such as kampus.example.
 *
 * It runs once per domain: when the demo coordinator already exists it stops before
 * changing anything. Reference data (buildings, rooms, categories, bookable rooms,
 * equipment) is read from the server and chosen by availability, never by ID. When the
 * server has fewer than 8 active rooms, a few fictional lecture rooms are added in
 * Gedung A, B and GKU first. Sign-ins are limited to 10 per 15 minutes and
 * registrations to 8 per hour per address: a run signs in four times (the Admin and
 * three staff accounts, each keeping its session to the end) and registers four reporters.
 *
 * Exit codes: 0 done (or dry run); 2 stopped before anything was created; 1 stopped
 * after something was created. A failure prints the endpoint, status and error code,
 * everything created so far with the last step it reached, and which accounts are
 * uncertain because an answer was lost.
 */
import { randomInt, randomUUID } from "node:crypto";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

import sharp from "sharp";

// ---------------------------------------------------------------------------
// Errors and progress output. Passwords, tokens and cookies are never printed.

/** A check failed, or the demo data already exists. */
class SeedAbort extends Error {}

class ApiFailure extends Error {
  constructor(
    readonly endpoint: string,
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
    readonly fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
  }
}

/**
 * Something the run created, or may have created. `note` is the last step it reached;
 * `unconfirmed` says why it is uncertain while the call that creates it has no answer.
 */
type Entry = { label: string; note?: string; unconfirmed?: string; account?: boolean };

const created: Entry[] = [];
const warnings: string[] = [];

function step(title: string) {
  console.log(`\n${title}`);
}

function show(entry: Entry) {
  console.log(`  + ${entry.label}${entry.note ? `: ${entry.note}` : ""}`);
}

/** Lists what a create call returned at once, so a later failure still reports it. */
function record(label: string, note?: string): Entry {
  const entry: Entry = { label, note };
  created.push(entry);
  show(entry);
  return entry;
}

/** Lists an entry before a call whose answer could be lost; `confirm` or `drop` it once the answer is in. */
function tentative(label: string, unconfirmed: string, account = false): Entry {
  const entry: Entry = { label, unconfirmed, account };
  created.push(entry);
  return entry;
}

function confirm(entry: Entry, note?: string) {
  entry.unconfirmed = undefined;
  entry.note = note;
  show(entry);
}

function drop(entry: Entry) {
  const index = created.indexOf(entry);
  if (index >= 0) created.splice(index, 1);
}

/** The step an entry has reached; a failure report shows the last one. */
function progress(entry: Entry, note: string, quiet = false) {
  entry.note = note;
  if (!quiet) console.log(`    ${note}`);
}

function warn(line: string) {
  warnings.push(line);
  console.log(`  ! ${line}`);
}

/**
 * True when the server certainly did not carry a request out: a 4xx answer, or a 5xx
 * code the route returns only before changing anything. A lost answer or any other
 * 5xx leaves it uncertain.
 */
function refused(error: unknown, codes: string[] = []) {
  return error instanceof ApiFailure && ((error.status >= 400 && error.status < 500) || codes.includes(error.code));
}

/** Registration answers that mean no account was left behind (see src/app/api/v1/auth/register/route.ts). */
const registrationRefusals = ["REGISTRATION_UNAVAILABLE", "DIRECT_REGISTRATION_DISABLED", "REPORTER_PROFILE_NOT_READY"];

// ---------------------------------------------------------------------------
// The server's clock and its Supabase project, as its responses report them.

/**
 * Offsets between the server's Date header and this computer's clock. Times sent to the
 * server (a loan start, a work log) follow the server's clock, so a computer clock that
 * runs behind or ahead cannot push them into the past or the future.
 */
const clockSamples: number[] = [];

function observeClock(header: string | null) {
  const stamped = Date.parse(header ?? "");
  if (!Number.isFinite(stamped)) return;
  // Whole seconds, stamped just before the answer left the server.
  clockSamples.push(stamped + 500 - Date.now());
  if (clockSamples.length > 25) clockSamples.shift();
}

/** How far the server's clock runs ahead of this computer's; under 2 s is within the header's precision. */
function clockOffset() {
  if (!clockSamples.length) return 0;
  const sorted = [...clockSamples].sort((left, right) => left - right);
  const median = sorted[Math.floor(sorted.length / 2)];
  return Math.abs(median) < 2000 ? 0 : median;
}

function serverNow() {
  return new Date(Date.now() + clockOffset());
}

/** The Supabase origin the app lets browsers connect to (connect-src of its Content-Security-Policy). */
let appSupabaseOrigin: string | undefined;

function observePolicy(header: string | null) {
  if (appSupabaseOrigin || !header) return;
  const directive = header.split(";").map((part) => part.trim()).find((part) => part.startsWith("connect-src "));
  const source = directive?.split(/\s+/).slice(1).find((token) => /^https?:\/\//.test(token));
  if (!source) return;
  try {
    appSupabaseOrigin = new URL(source).origin;
  } catch {
    // Not a URL.
  }
}

// ---------------------------------------------------------------------------
// HTTP: one session (cookie jar) per account, the same headers as the app's client.

type Envelope<T> = {
  data?: T;
  error?: { code?: string; message?: string; field_errors?: Record<string, string[]> };
  request_id?: string;
};

type RequestOptions = { body?: unknown; csrf?: string; idempotencyKey?: string; accept?: string; timeoutMs?: number };

const requestTimeoutMs = 120_000;

class Session {
  private readonly cookies = new Map<string, string>();
  private csrf?: string;

  constructor(readonly label: string, readonly origin: string) {}

  get signedIn() {
    return this.cookies.size > 0;
  }

  /** Keeps what Set-Cookie sets or clears. Secure and SameSite guide browsers; this jar serves one origin. */
  private absorb(response: Response) {
    for (const header of response.headers.getSetCookie()) {
      const [pair = "", ...attributes] = header.split(";");
      const separator = pair.indexOf("=");
      if (separator <= 0) continue;
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      const expired = attributes.some((attribute) => {
        const index = attribute.indexOf("=");
        const key = (index < 0 ? attribute : attribute.slice(0, index)).trim().toLowerCase();
        const raw = index < 0 ? "" : attribute.slice(index + 1).trim();
        if (key === "max-age") return Number(raw) <= 0;
        if (key === "expires") return Date.parse(raw) <= Date.now();
        return false;
      });
      if (expired || !value) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  private async exchange(method: string, path: string, options: RequestOptions = {}) {
    const url = new URL(path, this.origin);
    const endpoint = `${method} ${url.pathname} (sebagai ${this.label})`;
    const headers: Record<string, string> = {
      accept: options.accept ?? "application/json",
      origin: this.origin,
      "x-request-id": randomUUID(),
    };
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
    if (options.body !== undefined) headers["content-type"] = "application/json";
    if (options.csrf) headers["x-csrf-token"] = options.csrf;
    if (options.idempotencyKey) headers["idempotency-key"] = options.idempotencyKey;

    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        redirect: "manual",
        signal: AbortSignal.timeout(options.timeoutMs ?? requestTimeoutMs),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new ApiFailure(endpoint, 0, "NETWORK_ERROR", `Server tidak dapat dihubungi atau tidak menjawab (${reason}).`);
    }
    observeClock(response.headers.get("date"));
    observePolicy(response.headers.get("content-security-policy"));
    this.absorb(response);
    const text = await response.text();
    if (response.ok) return { endpoint, text };

    let envelope: Envelope<unknown> = {};
    try {
      envelope = JSON.parse(text) as Envelope<unknown>;
    } catch {
      // Not JSON, for example a gateway error page.
    }
    const location = response.headers.get("location");
    throw new ApiFailure(
      endpoint,
      response.status,
      envelope.error?.code ?? (location ? "REDIRECT" : "HTTP_ERROR"),
      envelope.error?.message
        ?? (location ? `Dialihkan ke ${new URL(location, this.origin).pathname}.` : text.replace(/\s+/g, " ").slice(0, 160)),
      envelope.request_id,
      envelope.error?.field_errors ?? {},
    );
  }

  private async json<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
    const { endpoint, text } = await this.exchange(method, path, options);
    if (!text) return undefined as T;
    try {
      return (JSON.parse(text) as Envelope<T>).data as T;
    } catch {
      throw new ApiFailure(endpoint, 200, "INVALID_RESPONSE", "Respons server bukan JSON.");
    }
  }

  get<T>(path: string) {
    return this.json<T>("GET", path);
  }

  /** A server-rendered page, for what the JSON API does not list. */
  async page(path: string) {
    return (await this.exchange("GET", path, { accept: "text/html" })).text;
  }

  /** Sign-in or registration: no CSRF token is needed, and the response starts the session. */
  async start<T>(path: string, body: unknown) {
    const result = await this.json<T>("POST", path, { body });
    this.csrf = undefined;
    return result;
  }

  private async csrfToken(refresh = false, timeoutMs?: number) {
    if (refresh || !this.csrf) {
      this.csrf = (await this.json<{ csrf_token: string }>("GET", "/api/v1/auth/csrf", { timeoutMs })).csrf_token;
    }
    return this.csrf;
  }

  /** A change (POST): double-submit CSRF token and a fresh idempotency key, as src/lib/http/client.ts sends them. */
  async mutate<T>(path: string, body: unknown = {}, timeoutMs?: number): Promise<T> {
    const idempotencyKey = randomUUID();
    try {
      return await this.json<T>("POST", path, { body, csrf: await this.csrfToken(false, timeoutMs), idempotencyKey, timeoutMs });
    } catch (error) {
      // CSRF is checked before any work, so one retry with a fresh token is safe.
      if (!(error instanceof ApiFailure && error.code === "CSRF_REJECTED")) throw error;
      return this.json<T>("POST", path, { body, csrf: await this.csrfToken(true, timeoutMs), idempotencyKey, timeoutMs });
    }
  }

  /** Ends this session only (the app signs out with local scope); the account stays usable. */
  async signOut() {
    if (!this.signedIn) return;
    await this.mutate("/api/v1/auth/logout", {}, 15_000);
    this.cookies.clear();
  }
}

/** Every session the run opened, signed out at the end whatever happened. */
const sessions: Session[] = [];

// ---------------------------------------------------------------------------
// Configuration

type Config = {
  origin: string; loopback: boolean; adminEmail: string; adminPassword: string; domain: string; output: string; dryRun: boolean;
  reportersViaAdmin: boolean;
};

const repoFile = (name: string) => fileURLToPath(new URL(`../${name}`, import.meta.url));

function readConfig(): Config {
  const value = (name: string) => process.env[name]?.trim() || undefined;
  const rawBase = value("SEED_BASE_URL");
  const adminEmail = value("SEED_ADMIN_EMAIL")?.toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!rawBase || !adminEmail || !adminPassword) {
    throw new SeedAbort("SEED_BASE_URL, SEED_ADMIN_EMAIL, dan SEED_ADMIN_PASSWORD wajib diisi, sebaiknya dari file env yang diabaikan Git "
      + "(node --env-file=.env.seed.local --import tsx scripts/seed-demo.ts).");
  }
  let base: URL;
  try {
    base = new URL(rawBase);
  } catch {
    throw new SeedAbort(`SEED_BASE_URL bukan URL yang valid: ${rawBase}`);
  }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname);
  if (base.protocol !== "https:" && !(base.protocol === "http:" && loopback)) {
    throw new SeedAbort("SEED_BASE_URL harus memakai https (http hanya untuk localhost), karena kata sandi ikut dikirim.");
  }
  const domain = (value("SEED_EMAIL_DOMAIN") ?? "kampus.example").toLowerCase();
  if (!/^(?=.{4,190}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]([a-z0-9-]*[a-z0-9])?$/.test(domain)) {
    throw new SeedAbort(`SEED_EMAIL_DOMAIN bukan nama domain yang valid: ${domain}`);
  }
  const output = resolve(value("SEED_OUTPUT") ?? repoFile(".env.demo.local"));
  return {
    origin: base.origin, loopback, adminEmail, adminPassword, domain, output,
    dryRun: value("SEED_DRY_RUN") === "1",
    reportersViaAdmin: value("SEED_REPORTERS_VIA_ADMIN") === "1",
  };
}

// ---------------------------------------------------------------------------
// Photo uploads go straight to Supabase Storage with the project's public key, as the browser sends them.

type StorageKey = { key: string; source: string; origin?: string };

/** Publishable keys known on this computer, each with the Supabase project it belongs to when that is known. */
function storageKeyCandidates(): StorageKey[] {
  const candidates: StorageKey[] = [];
  const explicit = process.env.SEED_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (explicit) candidates.push({ key: explicit, source: "SEED_SUPABASE_PUBLISHABLE_KEY" });
  const add = (values: Record<string, string | undefined>, source: string) => {
    const key = values.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
    const url = values.NEXT_PUBLIC_SUPABASE_URL?.trim();
    if (!key || !url) return;
    try {
      candidates.push({ key, source, origin: new URL(url).origin });
    } catch {
      // Not a URL: unusable.
    }
  };
  add(process.env, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY di lingkungan proses");
  for (const name of [".env.vercel.local", ".env.local"]) {
    try {
      add(parseEnv(readFileSync(repoFile(name), "utf8")), name);
    } catch {
      // Missing or unreadable: skipped. Only the two public values are ever used.
    }
  }
  return candidates;
}

/** SEED_SUPABASE_PUBLISHABLE_KEY, or else the first key that belongs to the Supabase project at `origin`. */
function storageKeyFor(candidates: StorageKey[], origin: string | undefined) {
  return candidates.find((candidate) => !candidate.origin || candidate.origin === origin);
}

// ---------------------------------------------------------------------------
// Fictional people and their accounts

const people = {
  dewi: { name: "Dewi Lestari", local: "dewi.lestari" },
  rudi: { name: "Rudi Hartono", local: "rudi.hartono" },
  agus: { name: "Agus Saputra", local: "agus.saputra" },
  andi: { name: "Andi Pratama", local: "andi.pratama" },
  siti: { name: "Siti Rahmawati", local: "siti.rahmawati" },
  budi: { name: "Budi Santoso", local: "budi.santoso" },
  nadia: { name: "Nadia Putri", local: "nadia.putri" },
} as const;

type PersonKey = keyof typeof people;
type ReporterKey = "andi" | "siti" | "budi" | "nadia";
type StaffKey = "dewi" | "rudi" | "agus";
const reporterKeys: ReporterKey[] = ["andi", "siti", "budi", "nadia"];

function emailOf(key: PersonKey, domain: string) {
  return `${people[key].local}@${domain}`;
}

type Role = "COORDINATOR" | "TECHNICIAN" | "REPORTER";
type DemoAccount = {
  role: Role;
  index: number;
  name: string;
  email: string;
  /** The password in force: the reporter's own, or the Admin's temporary one until it is changed. */
  password: string;
  temporary: boolean;
  /** False while the registration that sets `password` has no answer from the server. */
  confirmed: boolean;
  /** A new password sent to the server, kept here until the server confirms it. */
  nextPassword?: string;
  scope?: string;
};

const roleLabels: Record<Role, string> = { COORDINATOR: "Koordinator", TECHNICIAN: "Teknisi", REPORTER: "Pelapor" };

const passwordAlphabet = [
  "abcdefghijkmnopqrstuvwxyz",
  "ABCDEFGHJKLMNPQRSTUVWXYZ",
  "23456789",
  "!@%^*-_+?.:~",
];

/** 20 random characters with every class the app and Supabase Auth ask for, and nothing a .env file must escape. */
function newPassword(length = 20) {
  const pick = (characters: string) => characters[randomInt(characters.length)];
  const every = passwordAlphabet.join("");
  const characters = passwordAlphabet.map(pick);
  while (characters.length < length) characters.push(pick(every));
  for (let index = characters.length - 1; index > 0; index -= 1) {
    const other = randomInt(index + 1);
    [characters[index], characters[other]] = [characters[other], characters[index]];
  }
  return characters.join("");
}

/**
 * The demo accounts as KEY=VALUE lines. The file is created before anything else and
 * rewritten before and after every call that sets a password, so a password the server
 * may already use is always in it, marked "belum dikonfirmasi" until the answer arrives.
 */
class AccountFile {
  readonly accounts: DemoAccount[] = [];
  private written = false;

  constructor(readonly path: string, private readonly origin: string) {}

  /** Creates the file exclusively: proves the path can be written and never replaces an earlier file. */
  create() {
    try {
      writeFileSync(this.path, this.render(), { encoding: "utf8", mode: 0o600, flag: "wx" });
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "EEXIST") {
        throw new SeedAbort(`${this.path} sudah ada dan mungkin berisi kata sandi dari proses sebelumnya. Pindahkan file itu atau set SEED_OUTPUT ke file lain.`);
      }
      if (code === "ENOENT") throw new SeedAbort(`Folder untuk SEED_OUTPUT tidak ada: ${dirname(this.path)}`);
      throw new SeedAbort(`SEED_OUTPUT tidak dapat ditulis (${code ?? String(error)}): ${this.path}`);
    }
    this.written = true;
  }

  add(account: DemoAccount) {
    this.accounts.push(account);
    this.save();
  }

  remove(account: DemoAccount) {
    const index = this.accounts.indexOf(account);
    if (index >= 0) this.accounts.splice(index, 1);
    this.save();
  }

  /** Coordinator first, then technicians, then reporters. */
  ordered() {
    const order: Role[] = ["COORDINATOR", "TECHNICIAN", "REPORTER"];
    return [...this.accounts].sort((left, right) => order.indexOf(left.role) - order.indexOf(right.role) || left.index - right.index);
  }

  save() {
    writeFileSync(this.path, this.render(), { encoding: "utf8", mode: 0o600 });
  }

  /** Removes the file this run created when no account ever went into it, so the run can simply be repeated. */
  discardIfEmpty() {
    if (!this.written || this.accounts.length) return;
    try {
      unlinkSync(this.path);
      this.written = false;
    } catch {
      // Left in place; it holds no password.
    }
  }

  private render() {
    const lines = [
      "# Akun demo SIPEKA (data fiktif), dibuat oleh scripts/seed-demo.ts.",
      `# Server: ${this.origin}`,
      `# Diperbarui: ${new Date().toISOString()}`,
      "# Berisi kata sandi: jangan di-commit dan jangan dibagikan di tempat umum.",
      "# \"belum dikonfirmasi\": permintaannya sudah dikirim, tetapi jawaban server belum diterima.",
    ];
    for (const account of this.ordered()) {
      const key = `DEMO_${account.role}_${account.index}`;
      const state = !account.confirmed
        ? " (belum dikonfirmasi: pendaftaran terkirim, akun mungkin belum ada)"
        : account.nextPassword
          ? ` (belum dikonfirmasi: kata sandi baru; bila tidak bisa masuk, pakai ${key}_TEMPORARY_PASSWORD)`
          : account.temporary ? " (masih kata sandi sementara dari Admin)" : "";
      lines.push("", `# ${roleLabels[account.role]}${state}`);
      lines.push(`${key}_NAME="${account.name}"`, `${key}_EMAIL="${account.email}"`, `${key}_PASSWORD="${account.nextPassword ?? account.password}"`);
      if (account.nextPassword) lines.push(`${key}_TEMPORARY_PASSWORD="${account.password}"`);
    }
    return `${lines.join("\n")}\n`;
  }
}

/** Set once the account file exists, for the failure report. */
let accountFile: AccountFile | undefined;
/** The demo email domain, for the failure report. */
let runDomain = "kampus.example";

// ---------------------------------------------------------------------------
// Campus time: Asia/Jakarta, UTC+7 all year.

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;
const campusOffset = 7 * hour;

function campusDay(instant: Date) {
  return new Date(instant.getTime() + campusOffset).toISOString().slice(0, 10);
}

function utcMidnight(date: string) {
  const [year, month, dayOfMonth] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, dayOfMonth);
}

function addDays(date: string, days: number) {
  return new Date(utcMidnight(date) + days * day).toISOString().slice(0, 10);
}

/** 0 is Sunday, as in PostgreSQL `extract(dow)` and the booking rules. */
function weekday(date: string) {
  return new Date(utcMidnight(date)).getUTCDay();
}

function campusInstant(date: string, minutesAfterMidnight: number) {
  return new Date(utcMidnight(date) + minutesAfterMidnight * minute - campusOffset);
}

function clockMinutes(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

const campusFormat = new Intl.DateTimeFormat("id-ID", {
  weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta",
});
const campusTime = new Intl.DateTimeFormat("id-ID", { timeStyle: "short", timeZone: "Asia/Jakarta" });

/** "Sen, 7 Des 2026, 10.00 WIB" */
function formatCampus(instant: Date) {
  return `${campusFormat.format(instant)} WIB`;
}

/** "Sen, 7 Des 2026, 10.00–12.00 WIB" */
function formatRange(startsAt: Date, endsAt: Date) {
  return `${campusFormat.format(startsAt)}–${campusTime.format(endsAt)} WIB`;
}

/** The first day from `date` on that is neither a Sunday nor a service holiday. */
function serviceDay(date: string, holidays: Set<string>) {
  let candidate = date;
  while (weekday(candidate) === 0 || holidays.has(candidate)) candidate = addDays(candidate, 1);
  return candidate;
}

// ---------------------------------------------------------------------------
// Reference data, read from the target

type Building = { id: string; code: string; name: string };
/** `isNew`: a fictional lecture room this run adds; its `id` is filled in once it exists. */
type Room = { id: string; code: string; name: string; building_id: string; is_active: boolean; isNew?: boolean };
type ServiceDomain = { id: string; code: string; name: string };
type TicketCategory = { id: string; code: string; name: string; service_domain_id: string };
type FacilityCategory = { id: string; code: string; name: string; is_active: boolean };
type Facility = { id: string; asset_code: string; name: string; room_id: string; is_active: boolean };
type Vendor = { id: string; code: string; name: string; is_active: boolean };
type Resource = {
  id: string; code: string; name: string; capacity: number; room_name: string; building_name: string;
  min_duration_minutes: number; max_duration_minutes: number; lead_time_minutes: number;
};
type OpeningRule = { day_of_week: number; opens_at: string; closes_at: string };
type EquipmentType = { id: string; code: string; name: string; max_loan_days: number; available_count: number };

type Reference = {
  buildings: Building[];
  /** Every room, inactive ones included, so a new room code never collides. */
  allRooms: Room[];
  /** Active rooms in active buildings: the ones reports can use. */
  rooms: Room[];
  domains: ServiceDomain[];
  categories: TicketCategory[];
  facilityCategories: FacilityCategory[];
  facilities: Facility[];
  vendors: Vendor[];
  holidays: Set<string>;
  resources: Resource[];
  equipmentTypes: EquipmentType[];
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The JSON array that follows `"key":` in `text`, read with bracket matching that skips strings. */
function jsonArrayAfter(text: string, key: string): unknown {
  const marker = `"${key}":[`;
  const start = text.indexOf(marker);
  if (start < 0) return undefined;
  const open = start + marker.length - 1;
  let depth = 0;
  let inString = false;
  for (let index = open; index < text.length; index += 1) {
    const character = text[index];
    if (inString) {
      if (character === "\\") index += 1;
      else if (character === "\"") inString = false;
    } else if (character === "\"") {
      inString = true;
    } else if (character === "[" || character === "{") {
      depth += 1;
    } else if (character === "]" || character === "}") {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(open, index + 1));
        } catch {
          return undefined;
        }
      }
    }
  }
  return undefined;
}

function decodeHtml(value: string) {
  return value.replace(/&quot;/g, "\"").replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
}

/**
 * The JSON API has no list of equipment types, so they come from the Admin's
 * "Layanan dan katalog" page: the props React embeds for its asset form, or else the
 * rendered list. Only active types are kept, with how many assets are available.
 */
function parseEquipmentTypes(html: string): EquipmentType[] {
  const flight = [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)]
    .map((match) => {
      try {
        return JSON.parse(match[1]) as string;
      } catch {
        return "";
      }
    })
    .join("");
  const embedded = jsonArrayAfter(flight, "equipmentTypes");
  if (Array.isArray(embedded)) {
    const types = embedded.flatMap((item): EquipmentType[] => {
      if (!item || typeof item !== "object") return [];
      const value = item as Record<string, unknown>;
      if (typeof value.id !== "string" || !uuidPattern.test(value.id) || typeof value.name !== "string" || value.is_active === false) return [];
      return [{
        id: value.id,
        code: String(value.code ?? ""),
        name: value.name,
        max_loan_days: Number(value.max_loan_days),
        available_count: Number(value.available_count),
      }];
    }).filter((type) => Number.isFinite(type.max_loan_days) && Number.isFinite(type.available_count));
    if (types.length) return types;
  }

  const text = html.replace(/<!-- -->/g, "");
  const select = /<select[^>]*id="asset-type"[^>]*>([\s\S]*?)<\/select>/.exec(text)?.[1] ?? "";
  const ids = new Map([...select.matchAll(/<option value="([0-9a-f-]{36})">([^<]+)<\/option>/g)].map((match) => [decodeHtml(match[2]), match[1]]));
  const types: EquipmentType[] = [];
  const listed = /<strong>([^<]+)<\/strong><span class="badge[^"]*">Aktif<\/span><\/div><p[^>]*>(\d+) dari \d+ aset tersedia · maksimal (\d+) hari · <span[^>]*>([^<]+)<\/span>/g;
  for (const match of text.matchAll(listed)) {
    const id = ids.get(decodeHtml(match[1]));
    if (id) types.push({ id, code: decodeHtml(match[4]), name: decodeHtml(match[1]), max_loan_days: Number(match[3]), available_count: Number(match[2]) });
  }
  return types;
}

async function loadReference(admin: Session): Promise<Reference> {
  const items = async <T>(path: string) => (await admin.get<{ items: T[] }>(path)).items;
  const settings = await admin.get<{ timezone: string } | null>("/api/v1/admin/service-settings");
  if (!settings) throw new SeedAbort("Pengaturan layanan belum ada. Jalankan bootstrap Admin terlebih dahulu.");
  if (settings.timezone !== "Asia/Jakarta") warn(`Zona waktu layanan ${settings.timezone}; jadwal demo tetap dihitung dalam WIB.`);

  const buildings = await items<Building>("/api/v1/reference-data?entity=buildings");
  const activeBuildings = new Set(buildings.map((building) => building.id));
  const allRooms = await items<Room>("/api/v1/admin/master-data/rooms");
  const rooms = allRooms.filter((room) => room.is_active && activeBuildings.has(room.building_id));
  const reference: Reference = {
    buildings,
    allRooms,
    rooms,
    domains: await items<ServiceDomain>("/api/v1/reference-data?entity=service-domains"),
    categories: await items<TicketCategory>("/api/v1/reference-data?entity=ticket-categories"),
    facilityCategories: await items<FacilityCategory>("/api/v1/admin/master-data/facility-categories"),
    facilities: await items<Facility>("/api/v1/admin/master-data/facilities"),
    vendors: await items<Vendor>("/api/v1/admin/master-data/vendors"),
    holidays: new Set((await items<{ holiday_date: string }>("/api/v1/admin/service-holidays")).map((holiday) => holiday.holiday_date)),
    resources: await items<Resource>("/api/v1/bookable-resources"),
    equipmentTypes: parseEquipmentTypes(await admin.page("/app/admin/services")),
  };
  console.log(`  ${buildings.length} gedung, ${rooms.length} ruangan aktif, ${reference.categories.length} kategori laporan, `
    + `${reference.resources.length} ruang booking, ${reference.equipmentTypes.length} jenis alat, ${reference.holidays.size} hari libur layanan.`);
  if (!reference.equipmentTypes.length) {
    throw new SeedAbort("Jenis alat pinjaman tidak dapat dibaca dari halaman /app/admin/services, atau belum ada yang aktif.");
  }
  return reference;
}

// ---------------------------------------------------------------------------
// The plan: everything chosen before anything is created.

type Scope = { buildings: Building[]; categories: TicketCategory[] };
type Placed = "projector" | "leak" | "ac" | "lamp" | "socket" | "door" | "vendorAc" | "wifi";
type BookingSlot = { resource: Resource; startsAt: Date; endsAt: Date; participants: number; purpose: string };
type LoanWindow = { neededFrom: Date; dueAt: Date };
type LoanSlot = LoanWindow & { type: EquipmentType; purpose: string };
type TimeWindow = { building: Building; startsAt: Date; endsAt: Date };

type Plan = {
  rudi: Scope;
  agus: Scope;
  category: Record<"mechanical" | "electrical" | "construction" | "wifi" | "lms", TicketCategory>;
  facilityDomain: ServiceDomain;
  itDomain: ServiceDomain;
  /** Fictional lecture rooms to add first (none when the server already has enough rooms). */
  newRooms: Room[];
  rooms: Record<Placed, Room>;
  facilityRooms: Room[];
  /** Rooms for the readiness check, best first; the first one with a readiness template is used. */
  readinessRooms: Room[];
  bookings: { approved: BookingSlot; pending: BookingSlot };
  /** The active loan's times are set when it is requested (see activeLoanWindow); `estimate` is for the printed plan. */
  loans: { active: { type: EquipmentType; purpose: string; estimate: LoanWindow }; pending: LoanSlot };
  disruption: TimeWindow;
  maintenance: TimeWindow;
};

/** Rooms of the demo reports: the room name that fits, then the least used room, then the preferred building. */
const placements: Array<{ key: Placed; label: string; scope: "rudi" | "agus" | "any"; buildings: string[]; pattern: RegExp }> = [
  { key: "projector", label: "Proyektor (dikirim, duplikat, diikuti)", scope: "any", buildings: ["TULT", "GKU", "C", "D", "E", "A", "B"], pattern: /kuliah/i },
  { key: "leak", label: "Plafon bocor (perlu informasi)", scope: "any", buildings: ["D", "C", "E", "TULT", "GKU", "A", "B"], pattern: /umum|lorong|koridor/i },
  { key: "ac", label: "AC tidak dingin (dikerjakan)", scope: "rudi", buildings: ["A", "B", "GKU"], pattern: /kuliah|rapat/i },
  { key: "lamp", label: "Lampu padam (menunggu verifikasi)", scope: "rudi", buildings: ["A", "B", "GKU"], pattern: /kuliah|lab/i },
  { key: "socket", label: "Stop kontak (ditutup, dinilai)", scope: "rudi", buildings: ["A", "B", "GKU"], pattern: /kuliah|rapat/i },
  { key: "door", label: "Pintu (ditugaskan)", scope: "rudi", buildings: ["A", "B", "GKU"], pattern: /kuliah|rapat|layanan/i },
  { key: "vendorAc", label: "AC menetes (vendor, menunggu)", scope: "any", buildings: ["C", "D", "TULT", "E", "GKU", "A", "B"], pattern: /kuliah/i },
  { key: "wifi", label: "Wi-Fi (helpdesk, ditugaskan)", scope: "agus", buildings: ["E", "D", "C", "TULT"], pattern: /umum/i },
];

/** Reports whose text speaks of lectures, a lecturer or rows of seats; in a common area it is reworded. */
const lectureReports: Placed[] = ["projector", "ac", "lamp", "socket"];

/** A room used for teaching or meetings, as opposed to a corridor, lobby or common area. */
function lectureRoom(room: Room) {
  return /kuliah|kelas|lab|rapat|seminar|studio/i.test(room.name);
}

/** Open demo reports in these rooms would contradict a readiness check that finds everything working. */
const readinessConflicts: Placed[] = ["projector", "leak", "ac", "lamp", "door", "vendorAc"];

const maxFacilityRooms = 25;

/**
 * Fictional lecture rooms, added when the server has fewer than `minActiveRooms` active
 * rooms (production starts with one common area per building), so the facility reports
 * are about classrooms. A code that is taken in that building moves to the next number.
 */
const demoRoomSpecs = [
  { building: "A", number: 101 },
  { building: "B", number: 202 },
  { building: "GKU", number: 301 },
  { building: "GKU", number: 302 },
];
const minActiveRooms = 8;

function planNewRooms(reference: Reference): Room[] {
  if (reference.rooms.length >= minActiveRooms) return [];
  const taken = new Set(reference.allRooms.map((room) => `${room.building_id}:${room.code.toUpperCase()}`));
  const planned: Room[] = [];
  for (const spec of demoRoomSpecs) {
    const building = reference.buildings.find((item) => item.code.toUpperCase() === spec.building);
    if (!building) continue;
    const code = (number: number) => `${building.code.toUpperCase()}-${number}`;
    let number = spec.number;
    while (taken.has(`${building.id}:${code(number)}`) && number < spec.number + 50) number += 1;
    if (taken.has(`${building.id}:${code(number)}`)) continue;
    taken.add(`${building.id}:${code(number)}`);
    planned.push({ id: "", code: code(number), name: `Ruang Kuliah ${code(number)}`, building_id: building.id, is_active: true, isNew: true });
  }
  return planned;
}

function findCategory(categories: TicketCategory[], code: string, fallback: RegExp) {
  const found = categories.find((item) => item.code.toUpperCase() === code) ?? categories.find((item) => fallback.test(item.name));
  if (!found) throw new SeedAbort(`Kategori laporan ${code} tidak ditemukan atau nonaktif.`);
  return found;
}

async function planBookings(admin: Session, resources: Resource[], holidays: Set<string>) {
  if (!resources.length) throw new SeedAbort("Belum ada ruang yang dapat dipesan.");
  const today = campusDay(serverNow());
  const rules = new Map<string, OpeningRule[]>();
  const rulesOf = async (resource: Resource) => {
    if (!rules.has(resource.id)) {
      rules.set(resource.id, (await admin.get<{ rules: OpeningRule[] }>(`/api/v1/bookable-resources/${resource.id}/schedule`)).rules);
    }
    return rules.get(resource.id) ?? [];
  };

  // As close as possible to `offset` days ahead (any room that day before another day), from
  // `start` campus time, within opening hours, lead time (plus a 30-minute margin for the
  // run itself) and duration limits, off service holidays, and free according to the server.
  const find = async (offset: number, start: string, order: Resource[], other?: BookingSlot) => {
    for (const shift of [0, 1, -1, 2, -2, 3, -3, 4, 5, 6, 7]) {
      const date = addDays(today, offset + shift);
      if (date <= today || holidays.has(date)) continue;
      for (const resource of order) {
        const duration = Math.min(Math.max(120, resource.min_duration_minutes), resource.max_duration_minutes);
        const rule = (await rulesOf(resource)).find((item) => item.day_of_week === weekday(date));
        if (!rule) continue;
        const startMinutes = Math.max(clockMinutes(start), clockMinutes(rule.opens_at));
        if (startMinutes + duration > clockMinutes(rule.closes_at)) continue;
        const startsAt = campusInstant(date, startMinutes);
        const endsAt = new Date(startsAt.getTime() + duration * minute);
        if (startsAt.getTime() < serverNow().getTime() + (resource.lead_time_minutes + 30) * minute) continue;
        if (other && other.resource.id === resource.id && startsAt < other.endsAt && other.startsAt < endsAt) continue;
        const query = new URLSearchParams({ starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString() });
        const listed = await admin.get<{ items: Array<{ id: string; available: boolean | null }> }>(`/api/v1/bookable-resources?${query}`);
        if (listed.items.find((item) => item.id === resource.id)?.available === true) return { resource, startsAt, endsAt };
      }
    }
    return undefined;
  };

  const approved = await find(7, "10:00", resources);
  if (!approved) throw new SeedAbort("Tidak ada ruang booking yang kosong sekitar 7 hari lagi pukul 10.00 WIB.");
  const others = [...resources.filter((resource) => resource.id !== approved.resource.id), approved.resource];
  const approvedSlot: BookingSlot = {
    ...approved,
    participants: Math.min(12, approved.resource.capacity),
    purpose: "Diskusi kelompok tugas besar Rekayasa Perangkat Lunak",
  };
  const pending = await find(9, "13:00", others, approvedSlot);
  if (!pending) throw new SeedAbort("Tidak ada ruang booking yang kosong sekitar 9 hari lagi pukul 13.00 WIB.");
  return {
    approved: approvedSlot,
    pending: { ...pending, participants: Math.min(20, pending.resource.capacity), purpose: "Latihan presentasi tim untuk lomba inovasi mahasiswa" },
  };
}

function loanPurpose(type: EquipmentType, active: boolean) {
  if (/laptop/i.test(type.name)) {
    return active ? "Mengerjakan proyek kelompok Pemrograman Web di luar jam laboratorium" : "Pelatihan singkat pengolahan data untuk pengurus himpunan";
  }
  if (/proyektor/i.test(type.name)) {
    return active ? "Presentasi program kerja himpunan di ruang sekretariat" : "Seminar proposal tugas akhir yang diadakan himpunan mahasiswa";
  }
  return active ? `Kegiatan himpunan mahasiswa yang memerlukan ${type.name}` : `Acara diskusi himpunan mahasiswa yang memerlukan ${type.name}`;
}

/**
 * The active loan starts on the next 5-minute mark at least 5 minutes after `now` (a
 * request must start in the future) and is due at 16.00 about three service days
 * later, or earlier when the type's limit is shorter. Called right before the loan is
 * requested, so the hundred-odd requests before it cannot push the start into the past.
 */
function activeLoanWindow(maxLoanDays: number, holidays: Set<string>, now = serverNow()): LoanWindow {
  const neededFrom = new Date(Math.ceil((now.getTime() + 5 * minute) / (5 * minute)) * 5 * minute);
  let dueAt = campusInstant(serviceDay(addDays(campusDay(now), 3), holidays), 16 * 60);
  if (dueAt.getTime() - neededFrom.getTime() > maxLoanDays * day) {
    dueAt = new Date(Math.floor((neededFrom.getTime() + maxLoanDays * day - hour) / hour) * hour);
  }
  return { neededFrom, dueAt };
}

function planLoans(types: EquipmentType[], holidays: Set<string>) {
  const usable = types.filter((type) => type.available_count >= 1 && type.max_loan_days >= 1);
  if (!usable.length) throw new SeedAbort("Tidak ada jenis alat dengan aset yang tersedia untuk dipinjam.");
  const now = serverNow();
  const today = campusDay(now);
  // Types whose limit allows the full three days come first.
  const nominal = activeLoanWindow(Infinity, holidays, now);
  const fits = (type: EquipmentType) => type.max_loan_days * day >= nominal.dueAt.getTime() - nominal.neededFrom.getTime();
  const activeType = [...usable].sort((left, right) => Number(fits(right)) - Number(fits(left))
    || right.available_count - left.available_count || right.max_loan_days - left.max_loan_days || left.name.localeCompare(right.name))[0];
  const pendingType = usable.filter((type) => type.id !== activeType.id)
    .sort((left, right) => right.available_count - left.available_count || left.name.localeCompare(right.name))[0] ?? activeType;
  const pendingDay = serviceDay(addDays(today, 5), holidays);
  return {
    active: { type: activeType, purpose: loanPurpose(activeType, true), estimate: activeLoanWindow(activeType.max_loan_days, holidays, now) },
    pending: { type: pendingType, neededFrom: campusInstant(pendingDay, 8 * 60), dueAt: campusInstant(pendingDay, 16 * 60), purpose: loanPurpose(pendingType, false) },
  };
}

/** The first 06.00 or 18.00 campus time at least two hours away, so it always starts within the next 24 hours. */
function maintenanceWindow(building: Building): TimeWindow {
  const now = serverNow().getTime();
  const today = campusDay(new Date(now));
  for (const [date, minutes] of [[today, 6 * 60], [today, 18 * 60], [addDays(today, 1), 6 * 60], [addDays(today, 1), 18 * 60]] as const) {
    const startsAt = campusInstant(date, minutes);
    if (startsAt.getTime() >= now + 2 * hour) return { building, startsAt, endsAt: new Date(startsAt.getTime() + 3 * hour) };
  }
  throw new Error("Jadwal pemeliharaan tidak dapat dihitung.");
}

/** Who checks a room's readiness: the facility technician of its building, else the IT technician, else the coordinator. */
function readinessChecker(plan: Pick<Plan, "rudi" | "agus">, room: Room): StaffKey {
  if (plan.rudi.buildings.some((building) => building.id === room.building_id)) return "rudi";
  if (plan.agus.buildings.some((building) => building.id === room.building_id)) return "agus";
  return "dewi";
}

async function makePlan(admin: Session, reference: Reference): Promise<Plan> {
  const newRooms = planNewRooms(reference);
  reference.rooms.push(...newRooms);
  const { buildings, rooms, categories } = reference;
  if (!rooms.length) throw new SeedAbort("Belum ada ruangan aktif, dan Gedung A, B, atau GKU tidak ada untuk ruangan demo.");
  const buildingByCode = new Map(buildings.map((building) => [building.code.toUpperCase(), building]));
  const hasRooms = (building: Building) => rooms.some((room) => room.building_id === building.id);
  const preference = ["GKU", "TULT", "C", "D", "E", "A", "B"];
  const byPreference = [...buildings].sort((left, right) => {
    const rank = (building: Building) => {
      const index = preference.indexOf(building.code.toUpperCase());
      return index < 0 ? preference.length : index;
    };
    return rank(left) - rank(right) || left.name.localeCompare(right.name);
  });

  const facilityDomain = reference.domains.find((domain) => domain.code === "FACILITY");
  if (!facilityDomain) throw new SeedAbort("Domain layanan FACILITY tidak ditemukan.");
  const category = {
    mechanical: findCategory(categories, "MEKANIKAL", /mekanik/i),
    electrical: findCategory(categories, "ELEKTRIKAL", /elektri|listrik/i),
    construction: findCategory(categories, "BANGUNAN", /bangunan/i),
    wifi: findCategory(categories, "WIFI", /wi-?fi/i),
    lms: findCategory(categories, "LMS", /learning management|lms/i),
  };
  const itDomain = reference.domains.find((domain) => domain.id === category.wifi.service_domain_id);
  if (!itDomain || itDomain.id === facilityDomain.id) throw new SeedAbort("Kategori Wi-Fi harus berada di luar domain Fasilitas.");

  // Rudi: facilities in Gedung A, B and GKU, or the first building with rooms. Agus: IT in every
  // building, as a campus IT officer is, so a Wi-Fi request in GKU still has someone to assign;
  // his own demo requests sit in the other buildings, with E first.
  const rudiBuildings = ["A", "B", "GKU"].map((code) => buildingByCode.get(code)).filter((building): building is Building => Boolean(building));
  if (!rudiBuildings.some(hasRooms)) {
    const fallback = byPreference.find(hasRooms);
    if (fallback && !rudiBuildings.includes(fallback)) rudiBuildings.push(fallback);
  }
  let agusBuildings = buildings.filter((building) => !rudiBuildings.includes(building));
  if (!agusBuildings.some(hasRooms)) agusBuildings = [...buildings];
  const rudi: Scope = {
    buildings: rudiBuildings.slice(0, 20),
    categories: [category.mechanical, category.electrical, category.construction]
      .filter((item, index, all) => all.findIndex((other) => other.id === item.id) === index),
  };
  const remoteCategories = categories.filter((item) => item.service_domain_id !== facilityDomain.id);
  const agusHome = [...agusBuildings].sort((left, right) => Number(right.code.toUpperCase() === "E") - Number(left.code.toUpperCase() === "E"));
  const agus: Scope = {
    buildings: [...agusHome, ...buildings.filter((building) => !agusHome.includes(building))].slice(0, 20),
    categories: [category.wifi, category.lms, ...remoteCategories]
      .filter((item, index, all) => all.findIndex((other) => other.id === item.id) === index).slice(0, 20),
  };

  // Rooms are compared as objects: a planned room has no ID yet.
  const usage = new Map<Room, number>();
  const placed = {} as Record<Placed, Room>;
  for (const placement of placements) {
    const allowed = placement.scope === "rudi" ? rudi.buildings : placement.scope === "agus" ? agusHome : buildings;
    const allowedIds = new Set(allowed.map((building) => building.id));
    const rank = (room: Room) => {
      const code = buildings.find((building) => building.id === room.building_id)?.code.toUpperCase() ?? "";
      const index = placement.buildings.indexOf(code);
      return index < 0 ? placement.buildings.length : index;
    };
    const room = rooms.filter((candidate) => allowedIds.has(candidate.building_id)).sort((left, right) =>
      Number(!placement.pattern.test(left.name)) - Number(!placement.pattern.test(right.name))
      || (usage.get(left) ?? 0) - (usage.get(right) ?? 0)
      || rank(left) - rank(right)
      || left.code.localeCompare(right.code))[0];
    if (!room) throw new SeedAbort(`Tidak ada ruangan untuk laporan demo "${placement.key}".`);
    placed[placement.key] = room;
    usage.set(room, (usage.get(room) ?? 0) + 1);
  }

  const used = new Set(Object.values(placed));
  const buildingCode = (room: Room) => buildings.find((building) => building.id === room.building_id)?.code ?? "";
  const facilityRooms = [...rooms].sort((left, right) => Number(used.has(right)) - Number(used.has(left))
    || buildingCode(left).localeCompare(buildingCode(right)) || left.code.localeCompare(right.code));

  // The readiness check: an existing room (a new one has no readiness template), no open
  // demo report there that it would contradict, checked by the facility technician when
  // possible, a lecture room before a common area, a room without other demo reports first.
  const conflicting = new Set(readinessConflicts.map((key) => placed[key]));
  const checkerRank = (room: Room) => ["rudi", "agus", "dewi"].indexOf(readinessChecker({ rudi, agus }, room));
  const busy = (room: Room) => used.has(room) && room !== placed.socket;
  const readinessRooms = rooms.filter((room) => !room.isNew && !conflicting.has(room)).sort((left, right) =>
    checkerRank(left) - checkerRank(right)
    || Number(lectureRoom(right)) - Number(lectureRoom(left))
    || Number(busy(left)) - Number(busy(right))
    || left.code.localeCompare(right.code));

  const wifiBuilding = buildings.find((building) => building.id === placed.wifi.building_id);
  if (!wifiBuilding) throw new SeedAbort("Gedung untuk laporan Wi-Fi tidak ditemukan.");
  const now = serverNow().getTime();
  return {
    rudi,
    agus,
    category,
    facilityDomain,
    itDomain,
    newRooms,
    rooms: placed,
    facilityRooms: facilityRooms.slice(0, maxFacilityRooms),
    readinessRooms,
    bookings: await planBookings(admin, reference.resources, reference.holidays),
    loans: planLoans(reference.equipmentTypes, reference.holidays),
    disruption: { building: wifiBuilding, startsAt: new Date(now - 90 * minute), endsAt: new Date(now + 4 * day) },
    maintenance: maintenanceWindow(buildingByCode.get("GKU") ?? rudi.buildings[0] ?? buildings[0]),
  };
}

// ---------------------------------------------------------------------------
// Illustrations: simple drawings, each captioned "Foto ilustrasi".

type PhotoKey = "projector" | "airConditioner" | "socket" | "ceilingLamp";
const font = "Segoe UI, Arial, Helvetica, sans-serif";

function illustration(body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">${body}
<rect x="996" y="840" width="188" height="42" rx="10" fill="#111111" fill-opacity="0.6"/>
<text x="1090" y="868" font-family="${font}" font-size="20" fill="#ffffff" text-anchor="middle">Foto ilustrasi</text>
</svg>`;
}

const illustrations: Record<PhotoKey, string> = {
  projector: illustration(`<defs>
<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6ebee"/><stop offset="1" stop-color="#cdd6db"/></linearGradient>
<linearGradient id="ceiling" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8f9f9"/><stop offset="1" stop-color="#e2e6e8"/></linearGradient>
<linearGradient id="body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbfbfa"/><stop offset="1" stop-color="#c6c9c6"/></linearGradient>
<linearGradient id="beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff4c4" stop-opacity="0.85"/><stop offset="1" stop-color="#fff4c4" stop-opacity="0.1"/></linearGradient>
<linearGradient id="slide" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f6db3"/><stop offset="1" stop-color="#1b4a85"/></linearGradient>
</defs>
<rect width="1200" height="900" fill="url(#wall)"/>
<rect width="1200" height="150" fill="url(#ceiling)"/>
<path d="M0 75 H1200 M150 0 V150 M350 0 V150 M550 0 V150 M750 0 V150 M950 0 V150 M1150 0 V150" stroke="#d6dbde" stroke-width="3"/>
<rect y="148" width="1200" height="8" fill="#b7c1c7"/>
<rect x="600" y="176" width="540" height="22" rx="9" fill="#59626a"/>
<rect x="622" y="198" width="496" height="352" fill="#f3f5f6" stroke="#aab4b9" stroke-width="4"/>
<rect x="642" y="218" width="456" height="312" fill="url(#slide)"/>
<rect x="676" y="248" width="260" height="30" rx="5" fill="#eaf2fc"/>
<rect x="676" y="300" width="390" height="16" rx="5" fill="#b9d1ee"/>
<rect x="676" y="330" width="350" height="16" rx="5" fill="#b9d1ee"/>
<rect x="676" y="360" width="370" height="16" rx="5" fill="#b9d1ee"/>
<rect x="642" y="392" width="456" height="40" fill="#f7fbff" fill-opacity="0.85"/>
<rect x="642" y="440" width="456" height="12" fill="#081a2e" fill-opacity="0.6"/>
<rect x="642" y="462" width="456" height="26" fill="#ffffff" fill-opacity="0.55"/>
<rect x="642" y="218" width="456" height="312" fill="#ffffff" fill-opacity="0.15"/>
<rect x="264" y="150" width="18" height="100" fill="#7a848a"/>
<rect x="224" y="244" width="98" height="14" rx="6" fill="#68727a"/>
<polygon points="392,292 642,218 642,530 392,322" fill="url(#beam)"/>
<rect x="150" y="256" width="262" height="104" rx="24" fill="url(#body)" stroke="#a1a5a1" stroke-width="3"/>
<path d="M178 292 H262 M178 308 H262 M178 324 H262" stroke="#b1b5b1" stroke-width="6" stroke-linecap="round"/>
<circle cx="362" cy="307" r="38" fill="#2e343a"/>
<circle cx="362" cy="307" r="23" fill="#9cc3e8"/>
<circle cx="354" cy="298" r="7" fill="#ffffff" fill-opacity="0.85"/>
<circle cx="296" cy="278" r="16" fill="#f39c12" fill-opacity="0.3"/>
<circle cx="296" cy="278" r="7" fill="#f39c12"/>
<rect x="40" y="580" width="520" height="180" fill="#fbfcfc" stroke="#a9b2b7" stroke-width="6"/>
<rect x="40" y="760" width="520" height="12" fill="#98a1a6"/>
<rect y="800" width="1200" height="100" fill="#8a6a49"/>
<rect y="800" width="1200" height="14" fill="#a27f5a"/>`),
  airConditioner: illustration(`<defs>
<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#efe7da"/><stop offset="1" stop-color="#dbcfbd"/></linearGradient>
<linearGradient id="unit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dde2e5"/></linearGradient>
<linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000000" stop-opacity="0.18"/><stop offset="1" stop-color="#000000" stop-opacity="0"/></linearGradient>
</defs>
<rect width="1200" height="900" fill="url(#wall)"/>
<rect x="262" y="392" width="676" height="44" fill="url(#shade)"/>
<rect x="250" y="160" width="700" height="236" rx="42" fill="url(#unit)" stroke="#c8ced2" stroke-width="4"/>
<path d="M300 214 H720 M300 240 H660" stroke="#e6e9eb" stroke-width="8" stroke-linecap="round"/>
<rect x="250" y="318" width="700" height="10" fill="#d0d6d9"/>
<rect x="296" y="340" width="608" height="32" rx="16" fill="#bfc7cb"/>
<rect x="786" y="200" width="118" height="50" rx="10" fill="#1c252a"/>
<text x="845" y="235" font-family="${font}" font-size="28" fill="#ff9a4d" text-anchor="middle">16°C</text>
<circle cx="798" cy="276" r="6" fill="#2ecc71"/>
<g fill="none" stroke="#f0a560" stroke-width="9" stroke-linecap="round" stroke-opacity="0.75">
<path d="M360 410 c 28 28 -28 56 0 84 s -28 56 0 84"/>
<path d="M520 410 c 28 28 -28 56 0 84 s -28 56 0 84"/>
<path d="M680 410 c 28 28 -28 56 0 84 s -28 56 0 84"/>
<path d="M840 410 c 28 28 -28 56 0 84 s -28 56 0 84"/>
</g>
<path d="M950 300 H1020 V900" stroke="#f2f3f3" stroke-width="28" fill="none"/>
<path d="M1020 330 V900" stroke="#d3d8da" stroke-width="28" fill="none" stroke-dasharray="4 46"/>
<rect x="110" y="500" width="130" height="236" rx="20" fill="#ffffff" stroke="#c9c1b4" stroke-width="4"/>
<text x="175" y="542" font-family="${font}" font-size="26" fill="#c0392b" text-anchor="middle">31°</text>
<rect x="167" y="556" width="16" height="128" rx="8" fill="#ece9e4"/>
<rect x="167" y="590" width="16" height="94" rx="8" fill="#e74c3c"/>
<circle cx="175" cy="700" r="22" fill="#e74c3c"/>
<rect y="836" width="1200" height="64" fill="#c9b9a2"/>`),
  socket: illustration(`<defs>
<linearGradient id="wall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8ece4"/><stop offset="1" stop-color="#cbd2c6"/></linearGradient>
<linearGradient id="plate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdfdfb"/><stop offset="1" stop-color="#e2e2db"/></linearGradient>
<radialGradient id="recess" cx="0.5" cy="0.45" r="0.6"><stop offset="0" stop-color="#f1f1ec"/><stop offset="1" stop-color="#d7d7cf"/></radialGradient>
<radialGradient id="scorch" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#2e2016" stop-opacity="0.8"/><stop offset="0.6" stop-color="#4a3424" stop-opacity="0.35"/><stop offset="1" stop-color="#4a3424" stop-opacity="0"/></radialGradient>
</defs>
<rect width="1200" height="900" fill="url(#wall)"/>
<rect y="770" width="1200" height="130" fill="#b39a7b"/>
<rect y="770" width="1200" height="12" fill="#9c8467"/>
<g transform="rotate(-6 600 440)">
<rect x="390" y="232" width="440" height="440" rx="38" fill="#000000" fill-opacity="0.12"/>
<rect x="380" y="220" width="440" height="440" rx="38" fill="url(#plate)" stroke="#c4c4bc" stroke-width="5"/>
<circle cx="600" cy="440" r="152" fill="url(#recess)" stroke="#c6c6be" stroke-width="5"/>
<rect x="584" y="292" width="32" height="24" rx="5" fill="#b8b8b0"/>
<rect x="584" y="564" width="32" height="24" rx="5" fill="#b8b8b0"/>
<circle cx="544" cy="440" r="23" fill="#262626"/>
<circle cx="656" cy="440" r="23" fill="#262626"/>
<circle cx="420" cy="260" r="11" fill="#d2d2ca" stroke="#a9a9a1" stroke-width="3"/>
<circle cx="780" cy="620" r="11" fill="#d2d2ca" stroke="#a9a9a1" stroke-width="3"/>
</g>
<ellipse cx="676" cy="432" rx="96" ry="74" fill="url(#scorch)"/>
<path d="M240 900 C 280 820 380 770 452 742" stroke="#2c2c2c" stroke-width="18" fill="none" stroke-linecap="round"/>
<g transform="rotate(-28 500 720)">
<rect x="452" y="690" width="96" height="62" rx="16" fill="#303030"/>
<rect x="548" y="704" width="26" height="8" rx="4" fill="#b0b0b0"/>
<rect x="548" y="728" width="26" height="8" rx="4" fill="#b0b0b0"/>
</g>`),
  ceilingLamp: illustration(`<defs>
<linearGradient id="ceiling" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3f4f2"/><stop offset="1" stop-color="#cfd3d0"/></linearGradient>
<linearGradient id="room" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6d7680"/><stop offset="1" stop-color="#363d44"/></linearGradient>
<linearGradient id="dark" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#14191e" stop-opacity="0"/><stop offset="1" stop-color="#14191e" stop-opacity="0.55"/></linearGradient>
<radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fffbe8" stop-opacity="0.95"/><stop offset="1" stop-color="#fffbe8" stop-opacity="0"/></radialGradient>
</defs>
<rect width="1200" height="900" fill="url(#room)"/>
<polygon points="0,0 1200,0 1200,470 0,470" fill="url(#ceiling)"/>
<g stroke="#c4c9c6" stroke-width="3" fill="none">
<path d="M0 95 H1200 M0 205 H1200 M0 300 H1200 M0 385 H1200"/>
<path d="M120 0 L330 470 M360 0 L470 470 M600 0 V470 M840 0 L730 470 M1080 0 L870 470"/>
</g>
<ellipse cx="300" cy="150" rx="240" ry="95" fill="url(#glow)"/>
<ellipse cx="600" cy="150" rx="240" ry="95" fill="url(#glow)"/>
<ellipse cx="900" cy="150" rx="240" ry="95" fill="url(#glow)"/>
<ellipse cx="390" cy="345" rx="150" ry="60" fill="url(#glow)"/>
<g fill="#fffef6" stroke="#d9d6c8" stroke-width="4">
<rect x="180" y="122" width="240" height="56" rx="8"/>
<rect x="480" y="122" width="240" height="56" rx="8"/>
<rect x="780" y="122" width="240" height="56" rx="8"/>
<rect x="318" y="330" width="144" height="32" rx="6"/>
</g>
<g fill="#8f969b" stroke="#727a80" stroke-width="4">
<rect x="528" y="330" width="144" height="32" rx="6"/>
<rect x="738" y="330" width="144" height="32" rx="6"/>
</g>
<path d="M540 346 H660 M750 346 H870" stroke="#6b7277" stroke-width="6" stroke-linecap="round"/>
<rect x="0" y="470" width="1200" height="430" fill="url(#dark)"/>
<g fill="#2a3036">
<rect x="90" y="640" width="200" height="22" rx="6"/><rect x="110" y="662" width="14" height="110"/><rect x="256" y="662" width="14" height="110"/>
<rect x="420" y="640" width="200" height="22" rx="6"/><rect x="440" y="662" width="14" height="110"/><rect x="586" y="662" width="14" height="110"/>
<rect x="750" y="640" width="200" height="22" rx="6"/><rect x="770" y="662" width="14" height="110"/><rect x="916" y="662" width="14" height="110"/>
</g>`),
};

async function renderPhotos() {
  const photos = {} as Record<PhotoKey, Buffer>;
  for (const key of Object.keys(illustrations) as PhotoKey[]) {
    const jpeg = await sharp(Buffer.from(illustrations[key])).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
    if (jpeg.length >= 2_000_000) throw new SeedAbort(`Foto ilustrasi ${key} melebihi 2 MB.`);
    photos[key] = jpeg;
  }
  return photos;
}

// ---------------------------------------------------------------------------
// Steps that create data

type Profile = { id: string; displayName: string; email: string; role: string; mustChangePassword: boolean };
type TicketRef = { id: string; ticket_number: string; title: string };
/** A report with its line in the list of what was created. */
type Tracked = TicketRef & { entry: Entry };
type Summary = { ticket: TicketRef; expected: string; reporter: string; handler?: string; notes: string[] };
type Photo = { id: string; entry: Entry };
type Technician = { id: string; name: string };

const statusLabels: Record<string, string> = {
  SUBMITTED: "Dikirim",
  NEED_INFORMATION: "Perlu informasi",
  ASSIGNED: "Ditugaskan",
  IN_PROGRESS: "Dikerjakan",
  WAITING: "Menunggu",
  RESOLVED: "Menunggu verifikasi",
  CLOSED: "Ditutup",
  REJECTED: "Ditolak",
};

const photoLabels: Record<PhotoKey, string> = { projector: "proyektor", airConditioner: "AC", socket: "stop kontak", ceilingLamp: "lampu plafon" };

/**
 * Uploads one photo as the report form does: an upload intent, then the file to the
 * signed Storage URL the way supabase-js uploadToSignedUrl sends a File from the browser
 * (multipart body with cacheControl, the publishable key as apikey and bearer token),
 * then validation by the app.
 */
async function uploadPhoto(session: Session, owner: string, key: PhotoKey, jpeg: Buffer, keys: StorageKey[]): Promise<Photo> {
  const intent = await session.mutate<{ attachment: { id: string }; upload: { signed_url: string } }>(
    "/api/v1/attachments/upload-intents",
    { purpose: "REPORT", mime_type: "image/jpeg", size_bytes: jpeg.length },
  );
  const entry = record(`Foto ilustrasi ${photoLabels[key]} milik ${owner} (lampiran ${intent.attachment.id})`, "menunggu unggahan");
  const target = new URL(intent.upload.signed_url);
  const storageKey = storageKeyFor(keys, target.origin);
  // Never the full URL: its token authorises the upload.
  const endpoint = `PUT ${target.origin}/storage/v1/object/upload/sign (URL bertanda dari upload intent, `
    + `${storageKey ? `kunci publik dari ${storageKey.source}` : "tanpa kunci publik"})`;
  const headers: Record<string, string> = { "x-upsert": "false" };
  if (storageKey) {
    headers.apikey = storageKey.key;
    headers.authorization = `Bearer ${storageKey.key}`;
  }
  const body = new FormData();
  body.append("cacheControl", "3600");
  body.append("", new Blob([new Uint8Array(jpeg)], { type: "image/jpeg" }), `foto-ilustrasi-${key}.jpg`);
  let response: Response;
  try {
    response = await fetch(target, { method: "PUT", headers, body, signal: AbortSignal.timeout(requestTimeoutMs) });
  } catch (error) {
    throw new ApiFailure(endpoint, 0, "NETWORK_ERROR", `Penyimpanan foto tidak dapat dihubungi atau tidak menjawab (${error instanceof Error ? error.message : String(error)}).`);
  }
  const text = await response.text();
  if (!response.ok) {
    let detail: { error?: string; message?: string } = {};
    try {
      detail = JSON.parse(text) as { error?: string; message?: string };
    } catch {
      // Keep the raw text below.
    }
    throw new ApiFailure(endpoint, response.status, detail.error ?? "STORAGE_UPLOAD_FAILED", detail.message ?? text.replace(/\s+/g, " ").slice(0, 160));
  }
  progress(entry, "diunggah, belum divalidasi", true);
  await session.mutate(`/api/v1/attachments/${intent.attachment.id}/complete`);
  progress(entry, "diunggah dan divalidasi, belum ditautkan ke laporan");
  return { id: intent.attachment.id, entry };
}

async function versionOf(coordinator: Session, ticket: TicketRef) {
  return (await coordinator.get<{ ticket: { version: number } }>(`/api/v1/tickets/${ticket.id}`)).ticket.version;
}

async function triage(coordinator: Session, ticket: Tracked, category: TicketCategory, priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL") {
  await coordinator.mutate(`/api/v1/tickets/${ticket.id}/triage`, {
    action: "TRIAGE", category_id: category.id, priority, expected_version: await versionOf(coordinator, ticket),
  });
  progress(ticket.entry, `ditriase: ${category.name}, prioritas ${priority}`, true);
}

async function assignInternal(coordinator: Session, ticket: Tracked, technician: Technician) {
  await coordinator.mutate(`/api/v1/tickets/${ticket.id}/assignments`, {
    handler_type: "INTERNAL", internal_technician_id: technician.id, expected_version: await versionOf(coordinator, ticket),
  });
  progress(ticket.entry, `ditugaskan ke ${technician.name}`, true);
}

async function startWork(worker: Session, coordinator: Session, ticket: Tracked) {
  await worker.mutate(`/api/v1/tickets/${ticket.id}/transitions`, { action: "START", expected_version: await versionOf(coordinator, ticket) });
  progress(ticket.entry, "mulai dikerjakan", true);
}

async function workLog(worker: Session, ticket: Tracked, eventType: "INSPECTION" | "PROGRESS" | "ACTION", description: string) {
  await worker.mutate(`/api/v1/tickets/${ticket.id}/work-logs`, {
    event_type: eventType, visibility: "PUBLIC", description, occurred_at: serverNow().toISOString(), attachment_ids: [],
  });
  progress(ticket.entry, "catatan pekerjaan ditambahkan", true);
}

async function submitResult(worker: Session, coordinator: Session, ticket: Tracked, result: { finding: string; action: string; test: string; noPhoto: string }) {
  const resolution = await worker.mutate<{ id: string }>(`/api/v1/tickets/${ticket.id}/resolutions`, {
    finding: result.finding,
    action_summary: result.action,
    test_result: result.test,
    no_photo_reason: result.noPhoto,
    occurred_at: serverNow().toISOString(),
    attachment_ids: [],
    expected_version: await versionOf(coordinator, ticket),
  });
  progress(ticket.entry, "hasil pekerjaan dikirim", true);
  return resolution;
}

async function main() {
  const startedAt = Date.now();
  const config = readConfig();
  runDomain = config.domain;
  console.log(`Data demo SIPEKA untuk ${config.origin}${config.dryRun ? " (uji coba: tidak ada yang dibuat)" : ""}`);
  const accounts = new AccountFile(config.output, config.origin);
  if (!config.dryRun) {
    // Before signing in: proves the file can be written, and nothing can take its place in between.
    accounts.create();
    accountFile = accounts;
  }
  const storageKeys = storageKeyCandidates();
  const session = (label: string) => {
    const opened = new Session(label, config.origin);
    sessions.push(opened);
    return opened;
  };

  // Checks and the plan: nothing is created until both are done.
  step("1. Memeriksa server");
  const admin = session("Admin");
  await admin.start("/api/v1/auth/login", { email: config.adminEmail, password: config.adminPassword });
  const adminProfile = (await admin.get<{ user: Profile }>("/api/v1/auth/me")).user;
  if (adminProfile.role !== "ADMIN") throw new SeedAbort(`${config.adminEmail} bukan akun Administrator.`);
  if (adminProfile.mustChangePassword) throw new SeedAbort("Akun Admin masih memakai kata sandi sementara. Ganti dulu lewat aplikasi.");
  console.log(`  Masuk sebagai ${adminProfile.displayName}.`);

  const taken = async (email: string) => (await admin.get<{ items: Array<{ email: string }> }>(`/api/v1/admin/users?q=${encodeURIComponent(email)}`))
    .items.some((item) => item.email.toLowerCase() === email);
  const coordinatorEmail = emailOf("dewi", config.domain);
  if (await taken(coordinatorEmail)) {
    throw new SeedAbort(`Koordinator demo ${coordinatorEmail} sudah ada, jadi data demo sudah pernah dibuat di server ini. Tidak ada yang diubah.`);
  }
  for (const key of Object.keys(people) as PersonKey[]) {
    if (key !== "dewi" && await taken(emailOf(key, config.domain))) {
      throw new SeedAbort(`Email demo ${emailOf(key, config.domain)} sudah dipakai akun lain. Tidak ada yang diubah; pakai SEED_EMAIL_DOMAIN lain.`);
    }
  }
  console.log(`  Belum ada akun demo dengan domain ${config.domain}.`);
  const otherCoordinators = (await admin.get<{ total: number }>("/api/v1/admin/users?role=COORDINATOR&status=active")).total;

  const reference = await loadReference(admin);
  const offset = clockOffset();
  if (Math.abs(offset) >= 30_000) {
    console.log(`  Jam komputer ini ${offset > 0 ? "tertinggal" : "lebih cepat"} ${Math.round(Math.abs(offset) / 1000)} detik dari jam server; waktu demo mengikuti jam server.`);
  }
  const plan = await makePlan(admin, reference);
  const photos = await renderPhotos();
  const buildingName = (room: Room) => reference.buildings.find((building) => building.id === room.building_id)?.name ?? "";
  const where = (room: Room) => `${room.name} (${buildingName(room)})`;
  const lecture = (key: Placed) => lectureRoom(plan.rooms[key]);

  step("2. Rencana");
  if (plan.newRooms.length) {
    console.log(`  Ruangan baru, karena server baru punya ${reference.rooms.length - plan.newRooms.length} ruangan aktif: ${plan.newRooms.map(where).join(", ")}`);
  }
  console.log(`  Teknisi Rudi: ${plan.rudi.buildings.map((building) => building.name).join(", ")} · ${plan.rudi.categories.map((item) => item.name).join(", ")}`);
  console.log(`  Teknisi Agus: ${plan.agus.buildings.map((building) => building.name).join(", ")} · ${plan.agus.categories.map((item) => item.name).join(", ")}`);
  for (const placement of placements) console.log(`  ${placement.label}: ${where(plan.rooms[placement.key])}`);
  for (const placement of placements.filter((item) => lectureReports.includes(item.key) && !lecture(item.key))) {
    console.log(`  Catatan: "${placement.label}" ada di ${where(plan.rooms[placement.key])}, bukan ruang kuliah; teks laporannya disesuaikan.`);
  }
  console.log(`  Fasilitas demo untuk ${plan.facilityRooms.length} ruangan${reference.rooms.length > plan.facilityRooms.length ? ` (dari ${reference.rooms.length})` : ""}.`);
  const readinessFirst = plan.readinessRooms[0];
  console.log(readinessFirst
    ? `  Kesiapan ruang: ${where(readinessFirst)} oleh ${people[readinessChecker(plan, readinessFirst)].name}`
      + `${plan.readinessRooms.length > 1 ? " (ruangan berikutnya dicoba bila belum bertemplat kesiapan)" : ""}`
    : "  Kesiapan ruang: tidak ada ruangan yang cocok; langkah ini dilewati.");
  for (const [label, slot] of [["disetujui", plan.bookings.approved], ["menunggu", plan.bookings.pending]] as const) {
    console.log(`  Booking ${label}: ${slot.resource.name}, ${formatRange(slot.startsAt, slot.endsAt)}`);
  }
  console.log(`  Peminjaman aktif: 1 ${plan.loans.active.type.name}, mulai ±5 menit setelah permintaannya dibuat, `
    + `kembali sekitar ${formatCampus(plan.loans.active.estimate.dueAt)}`);
  console.log(`  Peminjaman menunggu: 1 ${plan.loans.pending.type.name}, ${formatRange(plan.loans.pending.neededFrom, plan.loans.pending.dueAt)}`);
  console.log(`  Gangguan Wi-Fi: ${plan.disruption.building.name}, sampai ${formatCampus(plan.disruption.endsAt)}`);
  console.log(`  Pemeliharaan: ${plan.maintenance.building.name}, ${formatRange(plan.maintenance.startsAt, plan.maintenance.endsAt)}`);
  console.log(`  Foto ilustrasi: ${Object.values(photos).map((jpeg) => `${Math.round(jpeg.length / 1024)} KB`).join(", ")}`);

  // Hosted Supabase expects the publishable key with every Storage request, as the browser sends it.
  const storageKey = storageKeyFor(storageKeys, appSupabaseOrigin);
  const hostedStorage = appSupabaseOrigin ? appSupabaseOrigin.startsWith("https://") : !config.loopback;
  if (storageKey) {
    console.log(`  Unggah foto: ${appSupabaseOrigin ?? "Supabase"} dengan kunci publik dari ${storageKey.source}`);
  } else if (!hostedStorage) {
    console.log(`  Unggah foto: ${appSupabaseOrigin ?? "Supabase lokal"} tanpa kunci publik (Supabase lokal)`);
  } else {
    const problem = `Kunci publik Supabase untuk ${appSupabaseOrigin ?? "server ini"} tidak ditemukan. Isi SEED_SUPABASE_PUBLISHABLE_KEY dengan `
      + "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY proyek itu (nilai publik yang sama dengan di Vercel), atau jalankan dari repo yang "
      + ".env.vercel.local-nya menunjuk proyek tersebut.";
    if (!config.dryRun) throw new SeedAbort(problem);
    warn(`${problem} Proses sungguhan akan berhenti di sini.`);
  }
  if (config.dryRun) {
    const blocked = existsSync(config.output) ? " (SUDAH ADA: proses sungguhan akan berhenti)"
      : existsSync(dirname(config.output)) ? "" : " (FOLDERNYA TIDAK ADA: proses sungguhan akan berhenti)";
    console.log(`  Akun dan kata sandi akan ditulis ke ${config.output}${blocked}`);
    console.log("\nUji coba selesai. Tidak ada data yang dibuat.");
    return;
  }
  console.log(`  Akun dan kata sandi: ${config.output}`);

  // Reporters first: if registration or photo storage is refused on this server, the run
  // stops having created as little as possible. Photos are uploaded now and linked to reports later.
  step(config.reportersViaAdmin ? "3. Pelapor (dibuat Admin) dan foto laporan" : "3. Pelapor (registrasi mandiri) dan foto laporan");
  const reporter = {} as Record<ReporterKey, Session>;
  const photo = {} as Record<PhotoKey, Photo>;
  const photoOwners: Record<ReporterKey, PhotoKey[]> = { andi: ["projector", "socket"], siti: ["airConditioner"], budi: ["ceilingLamp"], nadia: [] };
  for (const [index, key] of reporterKeys.entries()) {
    const reporterSession = session(people[key].name);
    const email = emailOf(key, config.domain);
    if (config.reportersViaAdmin) {
      // As for staff: the Admin creates the account, which signs in once with the
      // temporary password and sets its own, keeping that session.
      const entry = tentative(`Pelapor ${people[key].name} <${email}>`, "akunnya mungkin sudah dibuat, tetapi kata sandi sementaranya tidak diterima", true);
      let created: { user: { id: string }; temporary_password: string };
      try {
        created = await admin.mutate<{ user: { id: string }; temporary_password: string }>("/api/v1/admin/users", {
          display_name: people[key].name, email, role: "REPORTER", building_ids: [], ticket_category_ids: [],
        });
      } catch (error) {
        if (refused(error)) drop(entry);
        throw error;
      }
      const account: DemoAccount = { role: "REPORTER", index: index + 1, name: people[key].name, email, password: created.temporary_password, temporary: true, confirmed: true };
      accounts.add(account);
      confirm(entry, "dibuat Admin, kata sandi sementara");
      await reporterSession.start("/api/v1/auth/login", { email, password: account.password });
      const chosen = newPassword();
      account.nextPassword = chosen;
      accounts.save();
      try {
        await reporterSession.mutate("/api/v1/auth/password", { password: chosen, confirmation: chosen });
      } catch (error) {
        if (refused(error)) {
          account.nextPassword = undefined;
          accounts.save();
        } else {
          const prefix = `DEMO_${account.role}_${account.index}`;
          entry.unconfirmed = `penggantian kata sandi tidak terjawab; coba ${prefix}_PASSWORD, lalu ${prefix}_TEMPORARY_PASSWORD di ${accounts.path}`;
        }
        throw error;
      }
      account.password = chosen;
      account.nextPassword = undefined;
      account.temporary = false;
      accounts.save();
      progress(entry, "kata sandi sementara sudah diganti", true);
      reporter[key] = reporterSession;
      for (const photoKey of photoOwners[key]) photo[photoKey] = await uploadPhoto(reporterSession, people[key].name, photoKey, photos[photoKey], storageKeys);
      continue;
    }
    const password = newPassword();
    // Into the file before the request: if the answer is lost, the account may exist with this password.
    const account: DemoAccount = { role: "REPORTER", index: index + 1, name: people[key].name, email, password, temporary: false, confirmed: false };
    accounts.add(account);
    const entry = tentative(`Pelapor ${people[key].name} <${email}>`,
      `pendaftaran terkirim tanpa jawaban; akunnya mungkin ada dengan kata sandi bertanda "belum dikonfirmasi" di ${accounts.path}`, true);
    try {
      await reporterSession.start("/api/v1/auth/register", { display_name: people[key].name, email, password, password_confirmation: password });
    } catch (error) {
      if (refused(error, registrationRefusals)) {
        drop(entry);
        accounts.remove(account);
      }
      throw error;
    }
    account.confirmed = true;
    accounts.save();
    confirm(entry, "terdaftar");
    reporter[key] = reporterSession;
    for (const photoKey of photoOwners[key]) photo[photoKey] = await uploadPhoto(reporterSession, people[key].name, photoKey, photos[photoKey], storageKeys);
  }

  // Master data the reports refer to.
  step("4. Data induk: ruangan, fasilitas, dan vendor");
  for (const room of plan.newRooms) {
    const createdRoom = await admin.mutate<{ id: string }>("/api/v1/admin/master-data/rooms", { code: room.code, name: room.name, building_id: room.building_id });
    room.id = createdRoom.id;
    record(`Ruangan ${where(room)}, kode ${room.code}`);
  }

  const facilityKinds = {
    projector: { label: "Proyektor", prefix: "PRJ", pattern: /^proyektor/i, category: { code: "PRESENTASI", name: "Perangkat Presentasi" } },
    ac: { label: "AC", prefix: "AC", pattern: /^ac\b/i, category: { code: "PENDINGIN", name: "Pendingin Ruangan" } },
    accessPoint: { label: "Titik akses Wi-Fi", prefix: "AP", pattern: /^(titik akses|access point)/i, category: { code: "JARINGAN", name: "Perangkat Jaringan" } },
  } as const;
  type FacilityKind = keyof typeof facilityKinds;
  const facilityCategoryId = {} as Record<FacilityKind, string>;
  for (const kind of Object.keys(facilityKinds) as FacilityKind[]) {
    const wanted = facilityKinds[kind].category;
    const existing = reference.facilityCategories.find((item) => item.is_active && item.code.toUpperCase() === wanted.code)
      ?? reference.facilityCategories.find((item) => item.is_active && item.name.toLowerCase() === wanted.name.toLowerCase());
    if (existing) {
      facilityCategoryId[kind] = existing.id;
      continue;
    }
    const code = reference.facilityCategories.some((item) => item.code.toUpperCase() === wanted.code) ? `${wanted.code}-DEMO` : wanted.code;
    const category = await admin.mutate<FacilityCategory>("/api/v1/admin/master-data/facility-categories", { code, name: wanted.name });
    reference.facilityCategories.push(category);
    facilityCategoryId[kind] = category.id;
    record(`Kategori fasilitas ${wanted.name}, kode ${code}`);
  }

  const assetCodes = new Set(reference.facilities.map((facility) => facility.asset_code.toUpperCase()));
  const facilityIn = (room: Room, kind: FacilityKind) => reference.facilities.find((facility) =>
    facility.is_active && facility.room_id === room.id && facilityKinds[kind].pattern.test(facility.name));
  let facilityCount = 0;
  let facilityEntry: Entry | undefined;
  const facilityRoomCount = new Set<Room>();
  for (const room of plan.facilityRooms) {
    for (const kind of Object.keys(facilityKinds) as FacilityKind[]) {
      if (facilityIn(room, kind)) continue;
      const base = `${facilityKinds[kind].prefix}-${room.code.toUpperCase().replace(/[^A-Z0-9]+/g, "-")}`.slice(0, 70);
      let assetCode = base;
      for (let suffix = 2; assetCodes.has(assetCode); suffix += 1) assetCode = `${base}-${suffix}`;
      const facility = await admin.mutate<Facility>("/api/v1/admin/master-data/facilities", {
        name: `${facilityKinds[kind].label} ${room.name}`.slice(0, 160),
        asset_code: assetCode,
        room_id: room.id,
        facility_category_id: facilityCategoryId[kind],
      });
      assetCodes.add(assetCode);
      reference.facilities.push({ ...facility, is_active: true });
      facilityCount += 1;
      facilityRoomCount.add(room);
      const count = `${facilityCount} dibuat di ${facilityRoomCount.size} ruangan`;
      if (facilityEntry) progress(facilityEntry, count, true);
      else facilityEntry = record("Fasilitas demo (proyektor, AC, titik akses Wi-Fi)", count);
    }
  }
  if (facilityEntry) console.log(`    ${facilityEntry.note}`);
  else console.log("  Semua ruangan sudah memiliki fasilitas tersebut.");

  const vendorName = "CV Sejuk Mandiri Teknik";
  let vendor = reference.vendors.find((item) => item.is_active && (item.code.toUpperCase() === "SEJUK-MANDIRI" || item.name.toLowerCase() === vendorName.toLowerCase()));
  if (vendor) {
    console.log(`  Vendor ${vendor.name} sudah ada dan dipakai ulang.`);
  } else {
    vendor = await admin.mutate<Vendor>("/api/v1/admin/master-data/vendors", {
      code: reference.vendors.some((item) => item.code.toUpperCase() === "SEJUK-MANDIRI") ? "SEJUK-MANDIRI-2" : "SEJUK-MANDIRI",
      name: vendorName,
      service_description: "Perawatan, perbaikan, dan pengisian freon AC gedung kampus (data fiktif).",
      contact_name: "Hendra Wijaya",
      phone: null,
      email: `layanan.sejukmandiri@${config.domain}`,
    });
    record(`Vendor ${vendorName}`);
  }

  // Staff accounts: created by the Admin, then each signs in once with the temporary
  // password and sets its own, keeping that session for the rest of the run.
  step("5. Koordinator dan teknisi");
  const staff = [
    { key: "dewi", role: "COORDINATOR", index: 1, scope: undefined },
    { key: "rudi", role: "TECHNICIAN", index: 1, scope: plan.rudi },
    { key: "agus", role: "TECHNICIAN", index: 2, scope: plan.agus },
  ] as const;
  const staffAccount = {} as Record<StaffKey, { account: DemoAccount; userId: string; entry: Entry }>;
  for (const member of staff) {
    const email = emailOf(member.key, config.domain);
    // Listed before the request: if the answer is lost, the account may exist without a known password.
    const entry = tentative(`${roleLabels[member.role]} ${people[member.key].name} <${email}>`,
      "akunnya mungkin sudah dibuat, tetapi kata sandi sementaranya tidak diterima", true);
    let result: { user: { id: string }; temporary_password: string };
    try {
      result = await admin.mutate<{ user: { id: string }; temporary_password: string }>("/api/v1/admin/users", {
        display_name: people[member.key].name,
        email,
        role: member.role,
        building_ids: member.scope ? member.scope.buildings.map((building) => building.id) : [],
        ticket_category_ids: member.scope ? member.scope.categories.map((item) => item.id) : [],
      });
    } catch (error) {
      if (refused(error)) drop(entry);
      throw error;
    }
    const account: DemoAccount = {
      role: member.role,
      index: member.index,
      name: people[member.key].name,
      email,
      password: result.temporary_password,
      temporary: true,
      confirmed: true,
      scope: member.scope ? member.scope.buildings.map((building) => building.name).join(", ") : undefined,
    };
    accounts.add(account);
    staffAccount[member.key] = { account, userId: result.user.id, entry };
    confirm(entry, "dibuat Admin, kata sandi sementara");
  }
  const technicians = (await admin.get<{ items: Array<{ id: string; user_id: string | null }> }>("/api/v1/admin/master-data/technicians")).items;
  const technicianOf = (key: "rudi" | "agus"): Technician => {
    const found = technicians.find((item) => item.user_id === staffAccount[key].userId);
    if (!found) throw new SeedAbort(`Profil teknisi ${people[key].name} tidak ditemukan.`);
    return { id: found.id, name: people[key].name };
  };
  const rudiTechnician = technicianOf("rudi");
  const agusTechnician = technicianOf("agus");

  const signedInStaff = {} as Record<StaffKey, Session>;
  for (const member of staff) {
    const staffSession = session(people[member.key].name);
    const { account, entry } = staffAccount[member.key];
    await staffSession.start("/api/v1/auth/login", { email: account.email, password: account.password });
    const password = newPassword();
    // Into the file before the request, marked unconfirmed: if the answer is lost, either password may be the one in force.
    account.nextPassword = password;
    accounts.save();
    try {
      await staffSession.mutate("/api/v1/auth/password", { password, confirmation: password });
    } catch (error) {
      if (refused(error)) {
        account.nextPassword = undefined;
        accounts.save();
      } else {
        const key = `DEMO_${account.role}_${account.index}`;
        entry.unconfirmed = `penggantian kata sandi tidak terjawab; coba ${key}_PASSWORD, lalu ${key}_TEMPORARY_PASSWORD di ${accounts.path}`;
      }
      throw error;
    }
    account.password = password;
    account.nextPassword = undefined;
    account.temporary = false;
    accounts.save();
    signedInStaff[member.key] = staffSession;
    progress(entry, "kata sandi sementara sudah diganti", true);
    console.log(`    ${people[member.key].name} masuk dan mengganti kata sandi sementara.`);
  }
  const dewi = signedInStaff.dewi;
  const rudi = signedInStaff.rudi;
  const agus = signedInStaff.agus;

  // Facility reports, each through the normal transitions. Texts that speak of lectures
  // are reworded when the chosen room is a common area.
  step("6. Laporan fasilitas");
  const summaries: Summary[] = [];
  const file = async (key: ReporterKey, room: Room, fields: { title: string; description: string; facility?: FacilityKind; photo?: PhotoKey }): Promise<Tracked> => {
    const ticket = await reporter[key].mutate<TicketRef>("/api/v1/tickets", {
      room_id: room.id,
      facility_id: fields.facility ? facilityIn(room, fields.facility)?.id ?? null : null,
      title: fields.title.slice(0, 160),
      description: fields.description,
      urgent_flag: false,
      related_ticket_id: null,
      attachment_ids: fields.photo ? [photo[fields.photo].id] : [],
    });
    const entry = record(`${ticket.ticket_number} ${ticket.title}`, `dikirim oleh ${people[key].name}`);
    if (fields.photo) progress(photo[fields.photo].entry, `ditautkan ke ${ticket.ticket_number}`, true);
    return { ...ticket, entry };
  };
  const done = (ticket: Tracked, expected: string, reporterKey: ReporterKey, handler: string | undefined, notes: string[] = []) => {
    summaries.push({ ticket, expected, reporter: people[reporterKey].name, handler, notes });
    progress(ticket.entry, `${statusLabels[expected]}${notes.length ? ` (${notes.join(", ")})` : ""}`);
  };

  const projectorRoom = plan.rooms.projector;
  const projector = await file("andi", projectorRoom, {
    title: `Proyektor di ${projectorRoom.name} berkedip lalu mati sendiri`,
    description: "Sejak dua hari terakhir proyektor berkedip setiap beberapa menit, lalu padam sendiri dengan lampu indikator berwarna oranye. "
      + "Kabel HDMI dan kabel daya sudah dicabut dan dipasang ulang, tetapi masalahnya tetap muncul. "
      + (lecture("projector") ? "Kuliah pagi tadi terpaksa memakai layar laptop." : "Presentasi pagi tadi terpaksa memakai layar laptop."),
    facility: "projector",
    photo: "projector",
  });
  const repeat = await file("budi", projectorRoom, {
    title: `Proyektor ${projectorRoom.code} mati saat presentasi`,
    description: "Saat presentasi kelompok, proyektor tiba-tiba mati dua kali dalam satu jam. Setelah dinyalakan lagi, gambarnya sempat berkedip sebelum padam.",
    facility: "projector",
  });
  await reporter.siti.mutate(`/api/v1/tickets/${projector.id}/follow`);
  progress(projector.entry, `diikuti ${people.siti.name}`, true);
  await dewi.mutate(`/api/v1/tickets/${repeat.id}/duplicate`, {
    duplicate_of_ticket_id: projector.id,
    reason: "Masalah proyektor di ruangan yang sama sudah dilaporkan sebelumnya; penanganannya diikuti dari laporan utama.",
    expected_version: await versionOf(dewi, repeat),
  });
  done(projector, "SUBMITTED", "andi", undefined, ["foto", `diikuti ${people.siti.name}`, `duplikat: ${repeat.ticket_number}`]);
  done(repeat, "REJECTED", "budi", undefined, [`duplikat dari ${projector.ticket_number}`]);

  const leakRoom = plan.rooms.leak;
  const leak = await file("nadia", leakRoom, {
    title: `Air menetes dari plafon di ${leakRoom.name}`,
    description: "Ada rembesan air dari plafon di dekat tangga sehingga lantai di bawahnya basah dan licin. Petugas kebersihan sudah memasang tanda peringatan sementara.",
  });
  await dewi.mutate(`/api/v1/tickets/${leak.id}/triage`, {
    action: "REQUEST_INFORMATION",
    question: "Terima kasih atas laporannya. Mohon informasikan lantai dan sisi tangga yang bocor, serta apakah air masih menetes saat ini. "
      + "Bila memungkinkan, tambahkan foto titik rembesannya.",
    expected_version: await versionOf(dewi, leak),
  });
  done(leak, "NEED_INFORMATION", "nadia", undefined, ["menunggu jawaban pelapor"]);

  const doorRoom = plan.rooms.door;
  const door = await file("budi", doorRoom, {
    title: `Pintu ${doorRoom.name} sulit ditutup`,
    description: "Daun pintu turun dan bergesekan dengan lantai, jadi harus didorong kuat untuk menutup. Salah satu sekrup engsel atas tampak lepas.",
  });
  await triage(dewi, door, plan.category.construction, "MEDIUM");
  await assignInternal(dewi, door, rudiTechnician);
  done(door, "ASSIGNED", "budi", people.rudi.name, ["belum dimulai"]);

  const acRoom = plan.rooms.ac;
  const ac = await file("siti", acRoom, {
    title: `AC di ${acRoom.name} tidak dingin`,
    description: "AC menyala dan kipasnya berputar, tetapi udara yang keluar tidak dingin sejak dua hari terakhir. "
      + (lecture("ac") ? "Ruangan terasa pengap saat kuliah siang" : "Area ini terasa pengap pada siang hari")
      + ", padahal suhu sudah diatur ke 16°C.",
    facility: "ac",
    photo: "airConditioner",
  });
  await triage(dewi, ac, plan.category.mechanical, "HIGH");
  await assignInternal(dewi, ac, rudiTechnician);
  await startWork(rudi, dewi, ac);
  await workLog(rudi, ac, "INSPECTION", "Pemeriksaan awal: filter unit dalam sangat kotor dan tekanan freon di bawah normal. "
    + `Filter sudah dibersihkan; pengisian freon dijadwalkan ${lecture("ac") ? "setelah jam kuliah hari ini" : "sore ini"}.`);
  done(ac, "IN_PROGRESS", "siti", people.rudi.name, ["foto", "catatan pekerjaan"]);

  const lampRoom = plan.rooms.lamp;
  const lamp = await file("budi", lampRoom, {
    title: `Dua lampu di ${lampRoom.name} padam`,
    description: lecture("lamp")
      ? "Dua titik lampu di bagian belakang ruangan tidak menyala sehingga deretan kursi belakang gelap, terutama saat kuliah sore."
      : "Dua titik lampu di sisi belakang area ini tidak menyala sehingga bagian itu gelap, terutama menjelang sore.",
    photo: "ceilingLamp",
  });
  await triage(dewi, lamp, plan.category.electrical, "MEDIUM");
  await assignInternal(dewi, lamp, rudiTechnician);
  await startWork(rudi, dewi, lamp);
  await submitResult(rudi, dewi, lamp, {
    finding: "Driver kedua lampu LED rusak; instalasi kabelnya normal.",
    action: "Mengganti dua lampu LED panel beserta driver-nya.",
    test: "Semua lampu menyala normal tanpa berkedip selama 15 menit pengujian.",
    noPhoto: "Hasil dapat dilihat langsung di lokasi; foto hasil tidak diambil.",
  });
  done(lamp, "RESOLVED", "budi", people.rudi.name, ["foto", "menunggu verifikasi koordinator"]);

  const socketRoom = plan.rooms.socket;
  const socket = await file("andi", socketRoom, {
    title: `Stop kontak di ${socketRoom.name} tidak berfungsi`,
    description: (lecture("socket")
      ? "Stop kontak di dinding dekat meja depan tidak mengalirkan listrik, sehingga laptop pengajar tidak bisa diisi daya. "
      : "Stop kontak di dinding dekat meja informasi tidak mengalirkan listrik, sehingga laptop tidak bisa diisi daya. ")
      + "Penutupnya juga longgar dan ada bekas hitam di sekitar lubangnya.",
    photo: "socket",
  });
  await triage(dewi, socket, plan.category.electrical, "HIGH");
  await assignInternal(dewi, socket, rudiTechnician);
  await startWork(rudi, dewi, socket);
  await workLog(rudi, socket, "ACTION", "Daya ke stop kontak diputus dari panel. Terminal kabel di dalamnya longgar dan sedikit gosong.");
  const socketResult = await submitResult(rudi, dewi, socket, {
    finding: "Sambungan kabel yang longgar membuat terminal stop kontak panas berlebih.",
    action: "Mengganti stop kontak, merapikan sambungan kabel, dan memasang kembali penutupnya dengan kuat.",
    test: "Diuji dengan tester dan pengisi daya laptop; tegangan normal dan tidak ada panas berlebih.",
    noPhoto: "Pengujian dilakukan langsung bersama pelapor di lokasi.",
  });
  await dewi.mutate(`/api/v1/resolutions/${socketResult.id}/verifications`, {
    decision: "ACCEPTED",
    notes: "Pelapor mengonfirmasi stop kontak sudah berfungsi normal.",
    verified_at: serverNow().toISOString(),
    expected_version: await versionOf(dewi, socket),
  });
  progress(socket.entry, "diverifikasi dan ditutup", true);
  await reporter.andi.mutate(`/api/v1/tickets/${socket.id}/feedback`, {
    rating: 5,
    comment: "Cepat ditangani dan penyebabnya dijelaskan dengan jelas. Terima kasih, Pak Rudi!",
  });
  done(socket, "CLOSED", "andi", people.rudi.name, ["foto", "dinilai 5 bintang"]);

  const vendorRoom = plan.rooms.vendorAc;
  const vendorAc = await file("nadia", vendorRoom, {
    title: `AC di ${vendorRoom.name} meneteskan air`,
    description: "Unit AC di dinding depan meneteskan air cukup banyak sehingga lantai di bawahnya basah. Untuk sementara air ditampung dengan ember.",
    facility: "ac",
  });
  await triage(dewi, vendorAc, plan.category.mechanical, "HIGH");
  await dewi.mutate(`/api/v1/tickets/${vendorAc.id}/assignments`, {
    handler_type: "EXTERNAL",
    vendor_id: vendor.id,
    reason: "Perbaikan unit AC ditangani vendor perawatan AC.",
    expected_version: await versionOf(dewi, vendorAc),
  });
  progress(vendorAc.entry, `ditugaskan ke vendor ${vendor.name}`, true);
  // Vendors have no account: the coordinator records their work (PRD BR-011).
  await startWork(dewi, dewi, vendorAc);
  await workLog(dewi, vendorAc, "INSPECTION", `Teknisi ${vendor.name} sudah memeriksa unit: saluran pembuangan tersumbat dan pompa drainase rusak.`);
  await dewi.mutate(`/api/v1/tickets/${vendorAc.id}/transitions`, {
    action: "WAIT",
    reason_code: "PART",
    description: "Menunggu pompa drainase pengganti dari vendor, perkiraan tiba dalam dua hari kerja.",
    expected_version: await versionOf(dewi, vendorAc),
  });
  done(vendorAc, "WAITING", "nadia", vendor.name, ["vendor", "menunggu suku cadang"]);

  // Helpdesk requests for the IT officer.
  step("7. Permintaan helpdesk");
  const helpdesk = async (key: ReporterKey, body: Record<string, unknown>): Promise<Tracked> => {
    const ticket = await reporter[key].mutate<TicketRef>("/api/v1/helpdesk", body);
    return { ...ticket, entry: record(`${ticket.ticket_number} ${ticket.title}`, `dikirim oleh ${people[key].name}`) };
  };
  const wifiRoom = plan.rooms.wifi;
  const wifi = await helpdesk("nadia", {
    category_id: plan.category.wifi.id,
    room_id: wifiRoom.id,
    title: `Wi-Fi di ${plan.disruption.building.name} sering terputus`,
    description: `Sejak pagi Wi-Fi kampus di ${wifiRoom.name} tersambung lalu putus setiap beberapa menit, sehingga tidak bisa mengikuti kuis daring. `
      + "Teman-teman lain di lantai yang sama mengalami hal serupa.",
    urgent_flag: false,
    related_ticket_id: null,
    attachment_ids: [],
  });
  await triage(dewi, wifi, plan.category.wifi, "HIGH");
  await assignInternal(dewi, wifi, agusTechnician);
  done(wifi, "ASSIGNED", "nadia", people.agus.name, ["ditautkan ke pengumuman gangguan"]);

  const lms = await helpdesk("siti", {
    category_id: plan.category.lms.id,
    room_id: null,
    title: "Tidak bisa masuk LMS",
    description: "Setiap kali masuk ke LMS muncul pesan bahwa akun terkunci sementara, padahal kata sandi sudah benar. "
      + "Sudah dicoba dari laptop dan HP sejak kemarin malam.",
    urgent_flag: false,
    related_ticket_id: null,
    attachment_ids: [],
  });
  await triage(dewi, lms, plan.category.lms, "MEDIUM");
  await assignInternal(dewi, lms, agusTechnician);
  await startWork(agus, dewi, lms);
  await workLog(agus, lms, "PROGRESS", "Akun sedang diperiksa bersama admin LMS: kunci otomatis terpicu oleh sinkronisasi data mahasiswa yang belum selesai. "
    + "Kami kabari lagi setelah akun dibuka kembali.");
  done(lms, "IN_PROGRESS", "siti", people.agus.name, ["catatan pekerjaan"]);

  // Announcements by the coordinator.
  step("8. Pengumuman layanan");
  await dewi.mutate("/api/v1/announcements", {
    kind: "DISRUPTION",
    title: `Gangguan Wi-Fi di ${plan.disruption.building.name}`,
    body: `Wi-Fi di ${plan.disruption.building.name} terputus-putus sejak pagi karena access point bermasalah. `
      + "Tim TI sedang menanganinya; sementara gunakan jaringan seluler atau Wi-Fi di gedung lain.",
    building_id: plan.disruption.building.id,
    service_domain_id: plan.itDomain.id,
    starts_at: plan.disruption.startsAt.toISOString(),
    ends_at: plan.disruption.endsAt.toISOString(),
    ticket_number: wifi.ticket_number,
  });
  record(`Pengumuman gangguan Wi-Fi ${plan.disruption.building.name}`, `berlaku sampai ${formatCampus(plan.disruption.endsAt)}, tertaut ${wifi.ticket_number}`);
  await dewi.mutate("/api/v1/announcements", {
    kind: "MAINTENANCE",
    title: `Pemeliharaan panel listrik ${plan.maintenance.building.name}`,
    body: "Listrik di sebagian ruangan akan dipadamkan bergantian selama pemeliharaan panel utama. "
      + "Simpan pekerjaan Anda dan matikan perangkat sebelum jadwal dimulai.",
    building_id: plan.maintenance.building.id,
    service_domain_id: plan.facilityDomain.id,
    starts_at: plan.maintenance.startsAt.toISOString(),
    ends_at: plan.maintenance.endsAt.toISOString(),
    ticket_number: null,
  });
  record(`Pengumuman pemeliharaan ${plan.maintenance.building.name}`, formatRange(plan.maintenance.startsAt, plan.maintenance.endsAt));

  // Room bookings: one approved by the Admin, one waiting.
  step("9. Booking ruang");
  const book = async (key: ReporterKey, slot: BookingSlot) => {
    const booking = await reporter[key].mutate<{ id: string; version: number }>("/api/v1/bookings", {
      resource_id: slot.resource.id,
      purpose: slot.purpose,
      participant_count: slot.participants,
      starts_at: slot.startsAt.toISOString(),
      ends_at: slot.endsAt.toISOString(),
    });
    const entry = record(`Booking ${booking.id}: ${slot.resource.name}, ${formatRange(slot.startsAt, slot.endsAt)}, oleh ${people[key].name}`, "menunggu persetujuan");
    return { ...booking, entry };
  };
  const approvedBooking = await book("andi", plan.bookings.approved);
  await admin.mutate(`/api/v1/bookings/${approvedBooking.id}/decisions`, { decision: "APPROVE", expected_version: approvedBooking.version, reason: null });
  progress(approvedBooking.entry, "disetujui Admin");
  await book("nadia", plan.bookings.pending);

  // Equipment loans: one handed over, one waiting.
  step("10. Peminjaman alat");
  const lend = async (key: ReporterKey, slot: LoanSlot) => {
    const loan = await reporter[key].mutate<{ id: string; version: number }>("/api/v1/loans", {
      purpose: slot.purpose,
      needed_from: slot.neededFrom.toISOString(),
      due_at: slot.dueAt.toISOString(),
      items: [{ equipment_type_id: slot.type.id, quantity: 1 }],
    });
    const entry = record(`Peminjaman ${loan.id}: 1 ${slot.type.name} oleh ${people[key].name}, ${formatCampus(slot.neededFrom)} sampai ${formatCampus(slot.dueAt)}`,
      "menunggu persetujuan");
    return { ...loan, entry };
  };
  // Its times are set now, not at planning: after a hundred-odd requests a start planned
  // a few minutes ahead could already be past, and the server refuses a loan that starts in the past.
  const activeSlot: LoanSlot = { ...plan.loans.active, ...activeLoanWindow(plan.loans.active.type.max_loan_days, reference.holidays) };
  const activeLoan = await lend("siti", activeSlot);
  const loanDetail = await admin.get<{ availableAssets: Array<{ id: string; asset_code: string; condition: string; equipment_type_id: string }> }>(`/api/v1/loans/${activeLoan.id}`);
  const conditionRank = ["EXCELLENT", "GOOD", "FAIR"];
  const asset = loanDetail.availableAssets
    .filter((item) => item.equipment_type_id === activeSlot.type.id && conditionRank.includes(item.condition))
    .sort((left, right) => conditionRank.indexOf(left.condition) - conditionRank.indexOf(right.condition) || left.asset_code.localeCompare(right.asset_code))[0];
  if (!asset) throw new SeedAbort(`Tidak ada aset ${activeSlot.type.name} yang tersedia untuk dialokasikan.`);
  const approvedLoan = await admin.mutate<{ version: number }>(`/api/v1/loans/${activeLoan.id}/decisions`, {
    decision: "APPROVE", expected_version: activeLoan.version, asset_ids: [asset.id], reason: null,
  });
  progress(activeLoan.entry, `disetujui Admin, aset ${asset.asset_code}`, true);
  await admin.mutate(`/api/v1/loans/${activeLoan.id}/checkout`, { expected_version: approvedLoan.version });
  progress(activeLoan.entry, `diserahkan: ${asset.asset_code} sedang dipinjam, kembali ${formatCampus(activeSlot.dueAt)}`);
  await lend("budi", plan.loans.pending);

  // A readiness check where everything works (see makePlan for how the room is chosen).
  step("11. Pemeriksaan kesiapan ruang");
  let readinessUntil: Date | undefined;
  for (const room of plan.readinessRooms.slice(0, 10)) {
    const checker = readinessChecker(plan, room);
    const detail = await signedInStaff[checker].get<{ can_check: boolean; templates: Array<{ id: string; items: Array<{ id: string }> }> }>(`/api/v1/readiness/rooms/${room.id}`);
    const template = detail.templates.find((item) => item.items.length);
    if (!detail.can_check || !template) continue;
    const check = await signedInStaff[checker].mutate<{ status: string; valid_until: string }>("/api/v1/readiness/checks", {
      room_id: room.id,
      template_id: template.id,
      summary_notes: lectureRoom(room)
        ? "Pemeriksaan rutin sebelum kuliah pertama; semua item berfungsi baik."
        : "Pemeriksaan rutin harian; semua item berfungsi baik.",
      results: template.items.map((item) => ({ template_item_id: item.id, result: "PASS" })),
    });
    readinessUntil = new Date(check.valid_until);
    record(`Kesiapan ${where(room)} oleh ${people[checker].name}`, `semua item lolos, berlaku sampai ${formatCampus(readinessUntil)}`);
    break;
  }
  if (!readinessUntil) warn("Tidak ada ruangan bertemplat kesiapan yang cocok; pemeriksaan kesiapan dilewati.");

  // Self-check of the end state, then the summary.
  step("12. Memeriksa hasil");
  for (const summary of summaries) {
    const status = (await dewi.get<{ ticket: { status: string } }>(`/api/v1/tickets/${summary.ticket.id}`)).ticket.status;
    if (status !== summary.expected) warn(`${summary.ticket.ticket_number} berstatus ${status}, bukan ${summary.expected}.`);
  }
  console.log(`  ${summaries.length} laporan diperiksa.`);

  const seconds = Math.round((Date.now() - startedAt) / 1000);
  console.log(`\nSelesai dalam ${seconds} detik.`);
  console.log(`\nAkun demo (kata sandi ada di ${accounts.path}):`);
  for (const account of accounts.ordered()) {
    console.log(`  ${roleLabels[account.role].padEnd(12)} ${account.name.padEnd(16)} ${account.email}${account.scope ? `  [${account.scope}]` : ""}`);
  }
  console.log("\nLaporan dan helpdesk:");
  for (const summary of summaries) {
    const handler = summary.handler ? `, ${summary.handler}` : "";
    console.log(`  ${summary.ticket.ticket_number}  ${statusLabels[summary.expected].padEnd(19)} ${summary.ticket.title} (${summary.reporter}${handler}; ${summary.notes.join(", ")})`);
  }
  console.log("\nPerlu diperhatikan:");
  for (const line of warnings) console.log(`  - ${line}`);
  if (plan.newRooms.length) {
    console.log(`  - Ruangan demo ${plan.newRooms.map((room) => room.code).join(", ")} dibuat untuk data ini; nonaktifkan lewat Akun dan data induk bila tidak diperlukan lagi.`);
  }
  if (readinessUntil) console.log(`  - Status "Siap" ruangan berlaku sampai ${formatCampus(readinessUntil)}; sesudah itu ruangan perlu diperiksa ulang.`);
  console.log(`  - Gangguan Wi-Fi berlaku sampai ${formatCampus(plan.disruption.endsAt)}; pemeliharaan ${formatRange(plan.maintenance.startsAt, plan.maintenance.endsAt)}.`);
  if (otherCoordinators) {
    console.log(`  - ${otherCoordinators} koordinator lain yang sudah ada ikut menerima notifikasi laporan demo, seperti laporan sungguhan.`);
  }
}

// ---------------------------------------------------------------------------
// Failure report

function hintsFor(error: ApiFailure) {
  const hints: string[] = [];
  if (error.endpoint.includes("/api/v1/auth/register") && ["REGISTRATION_UNAVAILABLE", "DIRECT_REGISTRATION_DISABLED"].includes(error.code)) {
    hints.push(`Bila ini pendaftaran pelapor pertama, Supabase Auth mungkin menolak domain email ${runDomain} (validasi domain email), `
      + "atau pendaftaran langsung tanpa konfirmasi email belum aktif. Periksa pengaturan Auth proyek, atau coba lagi dengan "
      + "SEED_EMAIL_DOMAIN lain yang Anda kelola sendiri.");
  }
  if (error.code === "UNTRUSTED_ORIGIN") {
    hints.push("SEED_BASE_URL harus sama persis dengan APP_ORIGIN server: skema, nama host, dan port, tanpa garis miring di akhir.");
  }
  if (error.status === 429) {
    hints.push("Batas permintaan tercapai (masuk 10 kali per 15 menit, pendaftaran 8 kali per jam dari satu alamat). Tunggu sebelum mencoba lagi.");
  }
  if (!error.endpoint.startsWith("GET ") && !refused(error, registrationRefusals)) {
    hints.push("Jawaban server tidak diterima atau server gagal, jadi permintaan terakhir mungkin tetap diproses. Periksa datanya di aplikasi.");
  }
  return hints;
}

/** Lists what the run left on the server after a failure or an interruption, and returns the exit code. */
function reportStop(): number {
  if (!created.length) {
    accountFile?.discardIfEmpty();
    console.error("Tidak ada data yang dibuat.");
    return 2;
  }
  console.error("\nSudah dibuat sebelum berhenti:");
  for (const entry of created) {
    console.error(`  - ${entry.label}${entry.note ? ` (terakhir: ${entry.note})` : ""}`);
    if (entry.unconfirmed) console.error(`    BELUM PASTI: ${entry.unconfirmed}`);
  }
  if (accountFile?.accounts.length) console.error(`Kata sandi akun demo ada di ${accountFile.path}.`);
  if (created.some((entry) => entry.unconfirmed && entry.account)) {
    console.error("Bila akun yang belum pasti ada tetapi tidak dapat masuk, Admin dapat memberinya kata sandi baru dengan tombol "
      + "\"Reset kata sandi\" di daftar akun (/app/admin).");
  }
  console.error("Server kini sudah berisi data demo, jadi menjalankan ulang dengan domain yang sama akan dihentikan oleh pemeriksaan awal.");
  return 1;
}

function interrupted() {
  console.error("\nDIHENTIKAN dengan Ctrl+C. Permintaan yang sedang berjalan mungkin tetap diproses server.");
  process.exit(reportStop());
}

process.once("SIGINT", interrupted);
try {
  await main();
} catch (error) {
  if (error instanceof ApiFailure) {
    console.error(`\nGAGAL: ${error.endpoint} -> ${error.status} ${error.code}: ${error.message}${error.requestId ? ` (request ${error.requestId})` : ""}`);
    for (const [field, messages] of Object.entries(error.fieldErrors)) console.error(`  ${field}: ${messages.join(" ")}`);
    for (const hint of hintsFor(error)) console.error(`  Petunjuk: ${hint}`);
  } else if (error instanceof SeedAbort) {
    console.error(`\nDIHENTIKAN: ${error.message}`);
  } else {
    console.error("\nGAGAL:", error);
  }
  process.exitCode = reportStop();
} finally {
  process.off("SIGINT", interrupted);
}
// Ends every session the run opened (local scope only); the demo accounts stay usable.
await Promise.allSettled(sessions.map((opened) => opened.signOut()));
