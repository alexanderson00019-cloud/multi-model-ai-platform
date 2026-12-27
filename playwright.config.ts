import { defineConfig, devices } from "@playwright/test";
import { APP_ENV, APP_PORT, APP_URL, FAKE_PORT } from "./tests/support/test-env";

/**
 * Runs against the production build (npm run build first), a throwaway
 * database and local stand-ins for the AI providers. No real keys, no cost.
 */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 3,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: APP_URL,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
    viewport: { width: 1280, height: 850 },
    // For machines that already have a Chromium. Unset: the one Playwright installs.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  projects: [
    { name: "api", testMatch: "api/*.spec.ts" },
    { name: "ui", testMatch: "ui/*.spec.ts" },
    // Changes settings that affect every user, so it runs last and alone.
    { name: "global", testMatch: "global/*.spec.ts", dependencies: ["api", "ui"], fullyParallel: false },
  ],
  webServer: [
    {
      command: "tsx tests/support/fake-providers.ts",
      port: FAKE_PORT,
      env: { FAKE_PROVIDERS_PORT: String(FAKE_PORT) },
    },
    {
      command: `tsx tests/support/prepare-db.ts && next start -p ${APP_PORT}`,
      url: `${APP_URL}/api/health`,
      env: APP_ENV,
      timeout: 60_000,
    },
  ],
});
