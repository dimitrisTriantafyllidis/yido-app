import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests (backlog §4). `npm run test:e2e` builds the website and starts everything:
 * API on 5000, website on 3000 and the local inbox on 8025. They use their own database
 * (InvitationPlatform_E2E), so development data is never touched. Stop a running local app first.
 */
const root = path.resolve(__dirname, "../..");
const ci = !!process.env.CI;
// Edge ships with Windows, so no browser download is needed there.
const channel = !ci && process.platform === "win32" ? "msedge" : undefined;

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  forbidOnly: ci,
  retries: 0,
  workers: 2,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:3000",
    locale: "el-GR",
    timezoneId: "Europe/Athens",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    channel,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel } },
    { name: "phone", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, channel } },
  ],
  webServer: [
    {
      command: "node scripts/mail-catcher.mjs",
      cwd: root,
      url: "http://localhost:8025/api/messages",
      reuseExistingServer: false,
    },
    {
      command: "dotnet run --project src/InvitationPlatform.Api --no-launch-profile",
      cwd: root,
      url: "http://localhost:5000/health/ready",
      timeout: 240_000,
      reuseExistingServer: false,
      env: {
        ASPNETCORE_ENVIRONMENT: "Development",
        ASPNETCORE_URLS: "http://localhost:5000",
        ConnectionStrings__DefaultConnection:
          process.env.YIDO_E2E_SQL ??
          "Server=(localdb)\\MSSQLLocalDB;Database=InvitationPlatform_E2E;Trusted_Connection=True;TrustServerCertificate=True",
        // Real verification emails, caught by the local inbox.
        Security__AutoConfirmEmail: "false",
      },
    },
    {
      command: "npm run start",
      url: "http://localhost:3000/login",
      timeout: 60_000,
      reuseExistingServer: false,
    },
  ],
});
