import { defineConfig, devices } from "@playwright/test";
import { localSupabase } from "./fixtures/local-supabase";

/** Every test runs against the production build and the database on this machine. */

const PORT = 3100;
const { url, publishableKey } = localSupabase();
const phone = { isMobile: true, hasTouch: true };

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // A second try only records what went wrong. It never turns a failure into a pass.
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: true,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "en-GB",
    timezoneId: "Europe/Brussels",
    trace: "on-first-retry",
  },
  projects: [
    { name: "phone-360", use: { ...phone, viewport: { width: 360, height: 740 } } },
    { name: "phone-390", use: { ...phone, viewport: { width: 390, height: 844 } } },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    // The engine behind Safari. GitHub installs it, not every development machine has it.
    ...(process.env.CI ? [{ name: "iphone", use: devices["iPhone 15"] }] : []),
  ],
  webServer: {
    command: `npm run build && npm run start -- --port ${PORT}`,
    url: `http://localhost:${PORT}/sign-in`,
    timeout: 180_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: url,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
      SHOW_DEMO_ACCOUNTS: "false",
    },
  },
});
