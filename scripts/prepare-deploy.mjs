import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const runtimeFile = new URL(".env.vercel.local", root);
const bootstrapFile = new URL(".env.bootstrap.local", root);

for (const file of [runtimeFile, bootstrapFile]) {
  if (existsSync(file)) {
    console.error(`${fileURLToPath(file)} sudah ada. File tidak ditimpa; lanjutkan mengisi konfigurasi yang ada.`);
    process.exit(1);
  }
}

const secrets = ["CSRF_SECRET", "IDEMPOTENCY_HASH_SECRET", "RATE_LIMIT_HASH_SECRET", "CRON_SECRET"];
let runtime = readFileSync(new URL(".env.vercel.example", root), "utf8");
for (const name of secrets) {
  runtime = runtime.replace(new RegExp(`^${name}=.*$`, "m"), `${name}=${randomBytes(32).toString("hex")}`);
}

writeFileSync(runtimeFile, runtime, { flag: "wx", mode: 0o600 });
writeFileSync(bootstrapFile, [
  "# Local admin setup only. Never import this file into Vercel.",
  "# Supabase Connect: Session pooler (5432), or direct connection with IPv6.",
  "# Copy the actual connection string and percent-encode the database password.",
  "DATABASE_MIGRATION_URL=postgresql://postgres.YOUR_PROJECT_REF:YOUR_DATABASE_PASSWORD@YOUR_POOLER_HOST:5432/postgres",
  "BOOTSTRAP_ADMIN_EMAIL=replace-with-your-admin-email",
  "BOOTSTRAP_ADMIN_PASSWORD=replace-with-a-unique-admin-password",
  "",
].join("\n"), { flag: "wx", mode: 0o600 });

console.log("Dibuat .env.vercel.local dan .env.bootstrap.local. Empat secret aplikasi sudah diisi dengan nilai acak berbeda.");
console.log("Isi konfigurasi Supabase dan domain Vercel sesuai docs/DEPLOY_VERCEL_SUPABASE.md.");
console.log("Kredensial dan nilai secret tidak ditampilkan. Kedua file lokal diabaikan oleh Git.");
