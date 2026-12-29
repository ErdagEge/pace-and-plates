import { resolve } from "node:path";
import { defineConfig } from "@playwright/test";
import { localSupabase } from "../../fixtures/local-supabase";

const { ONLINE_VERSION } = process.env;
if (!ONLINE_VERSION) {
  throw new Error(
    'Read "Releases" in docs/architecture.md first. ONLINE_VERSION is missing: the folder with the version that is online.',
  );
}

const { url, publishableKey } = localSupabase();
const serve = (cwd: string, port: number) => ({
  command: `npm run build && npm run start -- --port ${port}`,
  cwd,
  url: `http://localhost:${port}/sign-in`,
  timeout: 180_000,
  env: {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey,
    SHOW_DEMO_ACCOUNTS: "false",
  },
});

export default defineConfig({
  testDir: ".",
  outputDir: "../../test-results",
  // The second test changes the database for good.
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  use: { actionTimeout: 10_000 },
  webServer: [serve(resolve(ONLINE_VERSION), 3101), serve(resolve("."), 3102)],
});
