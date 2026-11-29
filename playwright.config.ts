import { defineConfig } from "@playwright/test";

const chrome = process.env.PW_CHROME_PATH; // e.g. /usr/bin/google-chrome when Playwright's own browser can't be downloaded

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    // Must match NEXT_PUBLIC_SITE_URL: auth emails redirect there and the PKCE cookie is per host.
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    locale: "th-TH",
    timezoneId: "Asia/Bangkok",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: chrome ? { executablePath: chrome } : undefined,
  },
  webServer: process.env.E2E_BASE_URL ? undefined : { command: "npm run start", url: "http://localhost:3000", reuseExistingServer: true, timeout: 120_000, env: { RATE_LIMIT_IP_SCALE: "1000" } },
});
