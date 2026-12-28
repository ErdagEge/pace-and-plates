import { defineConfig } from "@playwright/test";

const { LIVE_URL, LIVE_PASSWORD, HTTPS_PROXY } = process.env;
if (!LIVE_URL || !LIVE_PASSWORD) {
  throw new Error(
    'Read "Releases" in docs/architecture.md first. LIVE_URL or LIVE_PASSWORD is missing.',
  );
}

export default defineConfig({
  testDir: ".",
  outputDir: "../../test-results",
  // One after the other. The last test looks for what the ones before it saved.
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  use: {
    baseURL: LIVE_URL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    proxy: HTTPS_PROXY ? { server: HTTPS_PROXY, bypass: "localhost,127.0.0.1" } : undefined,
  },
});
