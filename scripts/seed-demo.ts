import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

import { createClient, type User } from "@supabase/supabase-js";
import postgres from "postgres";

// Akun uji untuk setiap peran beserta beberapa laporan contoh. Data referensi
// (gedung, ruangan, fasilitas) datang dari supabase/seed.sql; skrip ini hanya
// membuat hal yang butuh akun Auth. Aman dijalankan berulang kali.

if (existsSync(".env.local")) loadEnvFile(".env.local");

const required = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY", "DATABASE_MIGRATION_URL", "SEED_DEMO_PASSWORD"] as const;
for (const name of required) {
  if (!process.env[name]) throw new Error(`${name} wajib tersedia di .env.local.`);
}

const password = process.env.SEED_DEMO_PASSWORD!;
if (password.length < 12) throw new Error("SEED_DEMO_PASSWORD minimal 12 karakter.");

// Semua akun memakai satu password yang diketahui, jadi jangan sampai masuk ke proyek produksi.
const supabaseUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);
if (!["127.0.0.1", "localhost"].includes(supabaseUrl.hostname) && process.env.SEED_DEMO_ALLOW_REMOTE !== "1") {
  throw new Error(`Menolak membuat akun demo di ${supabaseUrl.hostname}. Set SEED_DEMO_ALLOW_REMOTE=1 bila memang disengaja.`);
}

const building = {
  A: "10000000-0000-4000-8000-000000000001",
  B: "10000000-0000-4000-8000-000000000002",
  TULT: "10000000-0000-4000-8000-000000000003",
  GKU: "10000000-0000-4000-8000-000000000004",
  C: "10000000-0000-4000-8000-000000000005",
  D: "10000000-0000-4000-8000-000000000006",
  E: "10000000-0000-4000-8000-000000000007",
};
const category = {
  MEKANIKAL: "40000000-0000-4000-8000-000000000001",
  ELEKTRIKAL: "40000000-0000-4000-8000-000000000002",
  BANGUNAN: "40000000-0000-4000-8000-000000000003",
  WIFI: "40000000-0000-4000-8000-000000000004",
  SOFTWARE_LAB: "40000000-0000-4000-8000-000000000007",
  PERANGKAT_BELAJAR: "40000000-0000-4000-8000-000000000008",
};

type Role = "ADMIN" | "COORDINATOR" | "TECHNICIAN" | "REPORTER";
type DemoAccount = {
  key: string;
  email: string;
  displayName: string;
  role: Role;
  buildings?: string[];
  categories?: string[];
};

const accounts: DemoAccount[] = [
  { key: "admin", email: "admin.demo@example.test", displayName: "Admin Demo", role: "ADMIN" },
  { key: "coordinator", email: "koordinator.demo@example.test", displayName: "Koordinator Demo", role: "COORDINATOR" },
  {
    key: "techElectrical", email: "teknisi.listrik@example.test", displayName: "Teknisi Listrik Demo", role: "TECHNICIAN",
    buildings: [building.A, building.B, building.C, building.TULT],
    categories: [category.ELEKTRIKAL, category.MEKANIKAL],
  },
  {
    key: "techBuilding", email: "teknisi.bangunan@example.test", displayName: "Teknisi Bangunan Demo", role: "TECHNICIAN",
    buildings: Object.values(building),
    categories: [category.BANGUNAN, category.MEKANIKAL],
  },
  {
    key: "techIt", email: "teknisi.it@example.test", displayName: "Teknisi TI Demo", role: "TECHNICIAN",
    buildings: [building.TULT, building.GKU, building.D, building.E],
    categories: [category.WIFI, category.SOFTWARE_LAB, category.PERANGKAT_BELAJAR],
  },
  { key: "student", email: "mahasiswa.demo@example.test", displayName: "Mahasiswa Demo", role: "REPORTER" },
  { key: "lecturer", email: "dosen.demo@example.test", displayName: "Dosen Demo", role: "REPORTER" },
];

// Laporan berstatus SUBMITTED agar koordinator bisa langsung mencoba triase.
const tickets = [
  {
    id: "e0000000-0000-4000-8000-000000000001", reporter: "student",
    room: "20000000-0000-4000-8000-000000000001", facility: "50000000-0000-4000-8000-000000000001",
    title: "AC Ruang A-101 tidak dingin", urgent: false,
    description: "AC menyala tetapi hanya mengeluarkan angin biasa sejak pagi. Ruangan terasa panas saat kuliah.",
  },
  {
    id: "e0000000-0000-4000-8000-000000000002", reporter: "student",
    room: "20000000-0000-4000-8000-000000000010", facility: "50000000-0000-4000-8000-000000000006",
    title: "PC Lab A-201 nomor 01 tidak mau menyala", urgent: false,
    description: "Tombol power ditekan tetapi tidak ada lampu indikator. Kabel daya sudah dicek terpasang.",
  },
  {
    id: "e0000000-0000-4000-8000-000000000003", reporter: "lecturer",
    room: "20000000-0000-4000-8000-000000000002", facility: "50000000-0000-4000-8000-000000000002",
    title: "Lampu lorong lantai 1 Gedung A padam", urgent: true,
    description: "Seluruh lampu lorong lantai 1 padam sehingga area gelap pada sore hari dan berisiko bagi pejalan.",
  },
  {
    id: "e0000000-0000-4000-8000-000000000004", reporter: "lecturer",
    room: "20000000-0000-4000-8000-000000000015", facility: "50000000-0000-4000-8000-000000000014",
    title: "Sound system Aula GKU berdengung", urgent: false,
    description: "Speaker aula mengeluarkan dengung keras ketika mikrofon dinyalakan, mengganggu acara seminar.",
  },
  {
    id: "e0000000-0000-4000-8000-000000000005", reporter: "student",
    room: "20000000-0000-4000-8000-000000000016", facility: null,
    title: "Plafon GKU-301 bocor saat hujan", urgent: false,
    description: "Air menetes dari plafon di bagian belakang kelas ketika hujan deras dan lantai menjadi licin.",
  },
];

const supabase = createClient(supabaseUrl.toString(), process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const sql = postgres(process.env.DATABASE_MIGRATION_URL!, { prepare: false, max: 1 });

async function findAuthUsers(emails: string[]) {
  const found = new Map<string, User>();
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw error;
    for (const user of data.users) {
      const email = user.email?.toLowerCase();
      if (email && emails.includes(email)) found.set(email, user);
    }
    if (data.users.length < 100 || found.size === emails.length) break;
  }
  return found;
}

async function ensureAuthUser(account: DemoAccount, existing: User | undefined) {
  const attributes = {
    password,
    email_confirm: true,
    user_metadata: { ...existing?.user_metadata, display_name: account.displayName },
  };
  const { data, error } = existing
    ? await supabase.auth.admin.updateUserById(existing.id, attributes)
    : await supabase.auth.admin.createUser({ email: account.email, ...attributes });
  if (error || !data.user) throw error ?? new Error(`Akun Auth ${account.email} tidak terbentuk.`);
  return data.user.id;
}

try {
  const [{ count: buildingCount }] = await sql<Array<{ count: number }>>`
    select count(*)::int as count from app.buildings where id in ${sql(Object.values(building))}
  `;
  if (buildingCount !== Object.values(building).length) {
    throw new Error("Data gedung dari supabase/seed.sql belum ada. Jalankan `npm run db:reset` terlebih dahulu.");
  }

  const authUsers = await findAuthUsers(accounts.map((account) => account.email));
  const ids: Record<string, string> = {};
  for (const account of accounts) {
    ids[account.key] = await ensureAuthUser(account, authUsers.get(account.email));
  }

  await sql.begin(async (tx) => {
    for (const account of accounts) {
      await tx`
        insert into app.users (id, role_id, display_name, email, is_active, must_change_password)
        select ${ids[account.key]}, role.id, ${account.displayName}, ${account.email}, true, false
        from app.roles role where role.code = ${account.role}
        on conflict (id) do update set
          role_id = excluded.role_id,
          display_name = excluded.display_name,
          email = excluded.email,
          is_active = true,
          must_change_password = false
      `;
      if (account.role !== "TECHNICIAN") continue;
      // Profil teknisi INTERNAL dibuat oleh trigger users_sync_internal_technician.
      await tx`
        insert into app.technician_buildings (technician_id, building_id)
        select technician.id, building_id
        from app.technicians technician, unnest(${account.buildings!}::uuid[]) building_id
        where technician.user_id = ${ids[account.key]}
        on conflict do nothing
      `;
      await tx`
        insert into app.technician_ticket_categories (technician_id, ticket_category_id)
        select technician.id, category_id
        from app.technicians technician, unnest(${account.categories!}::uuid[]) category_id
        where technician.user_id = ${ids[account.key]}
        on conflict do nothing
      `;
    }

    await tx`
      insert into app.service_settings (id, unit_name, timezone, updated_by)
      values (1, 'Unit Fasilitas Demo', 'Asia/Jakarta', ${ids.admin})
      on conflict (id) do nothing
    `;

    for (const ticket of tickets) {
      const reporterId = ids[ticket.reporter];
      const inserted = await tx<Array<{ id: string }>>`
        insert into app.tickets (id, reporter_id, room_id, facility_id, title, description, urgent_flag, location_snapshot)
        select ${ticket.id}, ${reporterId}, room.id, facility.id, ${ticket.title}, ${ticket.description}, ${ticket.urgent},
          jsonb_build_object(
            'building', jsonb_build_object('code', building.code, 'name', building.name),
            'room', jsonb_build_object('code', room.code, 'name', room.name),
            'facility', case when facility.id is null then null
              else jsonb_build_object('code', facility.asset_code, 'name', facility.name) end
          )
        from app.rooms room
        join app.buildings building on building.id = room.building_id
        left join app.facilities facility on facility.id = ${ticket.facility} and facility.room_id = room.id
        where room.id = ${ticket.room}
        on conflict (id) do nothing
        returning id
      `;
      if (!inserted[0]) continue;
      const requestId = randomUUID();
      await tx`
        insert into app.ticket_status_histories (ticket_id, changed_by, from_status, to_status, request_id)
        values (${ticket.id}, ${reporterId}, null, 'SUBMITTED', ${requestId})
      `;
      await tx`
        insert into app.activity_logs (actor_id, ticket_id, action, resource_type, resource_id, safe_changes, request_id)
        values (${reporterId}, ${ticket.id}, 'TICKET_CREATED', 'ticket', ${ticket.id},
          ${tx.json({ urgent_flag: ticket.urgent, attachment_count: 0, source: "seed-demo" })}, ${requestId})
      `;
    }
  });

  console.log("Akun demo siap (password = SEED_DEMO_PASSWORD):");
  for (const account of accounts) console.log(`  ${account.role.padEnd(11)} ${account.email}`);
  console.log(`Laporan contoh: ${tickets.length} (status SUBMITTED).`);
} finally {
  await sql.end({ timeout: 5 });
}
