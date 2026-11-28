import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// Same default and override as playwright.config.ts.
const baseURL = new URL(process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000");
const server = spawn(process.execPath, [resolve(root, "node_modules/next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", baseURL.port], {
  cwd: root,
  env: process.env,
  stdio: ["ignore", "pipe", "pipe"],
  windowsHide: true,
});

server.stdout?.on("data", (chunk) => process.stdout.write(`[web] ${chunk}`));
server.stderr?.on("data", (chunk) => process.stderr.write(`[web] ${chunk}`));

async function waitForServer() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`Next.js berhenti sebelum siap (exit ${server.exitCode}).`);
    try {
      const response = await fetch(new URL("/api/v1/health", baseURL), { signal: AbortSignal.timeout(1_000) });
      if (response.ok) return;
    } catch {
      // Server masih melakukan bootstrap.
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 250));
  }
  throw new Error("Next.js tidak siap dalam 30 detik.");
}

async function runTests() {
  await waitForServer();
  return new Promise((resolveExit, reject) => {
    const runner = spawn(process.execPath, [resolve(root, "node_modules/playwright/cli.js"), "test"], {
      cwd: root,
      env: { ...process.env, PLAYWRIGHT_EXTERNAL_SERVER: "1" },
      stdio: "inherit",
      windowsHide: true,
    });
    runner.once("error", reject);
    runner.once("exit", (code) => resolveExit(code ?? 1));
  });
}

async function stopServer() {
  if (server.exitCode !== null || !server.pid) return;
  server.kill("SIGTERM");
  await Promise.race([
    new Promise((resolveStop) => server.once("exit", () => resolveStop())),
    new Promise((resolveStop) => setTimeout(resolveStop, 2_000)),
  ]);
  if (server.exitCode !== null || process.platform !== "win32") return;

  await new Promise((resolveStop) => {
    const killer = spawn("taskkill", ["/PID", String(server.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    const timeout = setTimeout(() => { killer.kill(); resolveStop(); }, 2_000);
    const finish = () => { clearTimeout(timeout); resolveStop(); };
    killer.once("exit", finish);
    killer.once("error", finish);
  });
}

let exitCode = 1;
try {
  exitCode = await runTests();
} finally {
  await stopServer();
}
process.exitCode = exitCode;
