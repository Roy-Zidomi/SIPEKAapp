import { defineConfig, devices } from "@playwright/test";

// When another server already listens on 3000, set PLAYWRIGHT_BASE_URL to a free
// port such as http://127.0.0.1:3100 and give the app the same APP_ORIGIN.
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  // The tests drive one `next dev` server and one local Supabase stack. With more
  // workers on an ordinary laptop, requests queue behind on-demand compiles and
  // a saved form can take longer than the 5 s an assertion waits, without
  // finishing the suite any sooner. Override with --workers when needed.
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  webServer: process.env.PLAYWRIGHT_EXTERNAL_SERVER ? undefined : {
    command: `node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port ${new URL(baseURL).port}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: "chromium-desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "chromium-mobile", use: { ...devices["Pixel 7"] } },
  ],
});
