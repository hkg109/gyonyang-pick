import { defineConfig } from "@playwright/test";

// Demo mode only: runs with no Supabase env, so data lives in .local/demo.json.
// Own port so a dev server (or another app) on 3000 is never mistaken for this one.
const url = "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  use: { baseURL: url, trace: "retain-on-failure" },
  webServer: {
    command: `npm run ${process.env.CI ? "start" : "dev"} -- --port 3100`,
    url,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
