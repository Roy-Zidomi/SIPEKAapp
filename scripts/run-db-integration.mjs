import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const status = spawnSync(process.execPath, [resolve(root, "node_modules/supabase/dist/supabase.js"), "status", "-o", "json"], {
  cwd: root,
  encoding: "utf8",
  windowsHide: true,
});
if (status.status !== 0) {
  process.stderr.write(status.stderr || "Supabase lokal belum berjalan. Jalankan `npx supabase start`.\n");
  process.exit(status.status ?? 1);
}

const local = JSON.parse(status.stdout);
// Suites share one database and some assert on global counts (e.g. active Admins),
// so files run one after another.
const runner = spawnSync(process.execPath, [resolve(root, "node_modules/vitest/vitest.mjs"), "run", "tests/integration", "--no-file-parallelism"], {
  cwd: root,
  env: {
    ...process.env,
    RUN_DB_INTEGRATION: "1",
    DATABASE_URL: local.DB_URL,
    NEXT_PUBLIC_SUPABASE_URL: local.API_URL,
    SUPABASE_SECRET_KEY: local.SECRET_KEY,
  },
  stdio: "inherit",
  windowsHide: true,
});
process.exitCode = runner.status ?? 1;
