import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests (backlog §4). `npm run test:e2e` builds the website and starts everything:
 * API on 5000, website on 3000 and the local inbox on 8025. They use their own database
 * (InvitationPlatform_E2E), so development data is never touched. Stop a running local app first.
 */
const root = path.resolve(__dirname, "../..");
// Ports can be moved (E2E_WEB_PORT etc.) to run the tests next to a running local app.
// The website must then be built with NEXT_PUBLIC_API_URL pointing at E2E_API_PORT.
const ports = {
  web: Number(process.env.E2E_WEB_PORT ?? 3000),
  api: Number(process.env.E2E_API_PORT ?? 5000),
  smtp: Number(process.env.E2E_SMTP_PORT ?? 1025),
  inbox: Number(process.env.E2E_INBOX_PORT ?? 8025),
};
process.env.E2E_API_URL = `http://localhost:${ports.api}`;
process.env.E2E_INBOX_URL = `http://localhost:${ports.inbox}`;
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
    baseURL: `http://localhost:${ports.web}`,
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
      url: `http://localhost:${ports.inbox}/api/messages`,
      env: { SMTP_PORT: String(ports.smtp), HTTP_PORT: String(ports.inbox) },
      reuseExistingServer: false,
    },
    {
      command: "dotnet run --project src/InvitationPlatform.Api --no-launch-profile",
      cwd: root,
      url: `http://localhost:${ports.api}/health/ready`,
      timeout: 240_000,
      reuseExistingServer: false,
      env: {
        ASPNETCORE_ENVIRONMENT: "Development",
        ASPNETCORE_URLS: `http://localhost:${ports.api}`,
        Frontend__Url: `http://localhost:${ports.web}`,
        Frontend__ApiUrl: `http://localhost:${ports.api}`,
        Email__SmtpPort: String(ports.smtp),
        ConnectionStrings__DefaultConnection:
          process.env.YIDO_E2E_SQL ??
          "Server=(localdb)\\MSSQLLocalDB;Database=InvitationPlatform_E2E;Trusted_Connection=True;TrustServerCertificate=True",
        // Real verification emails, caught by the local inbox.
        Security__AutoConfirmEmail: "false",
      },
    },
    {
      command: `npm run start -- -p ${ports.web}`,
      url: `http://localhost:${ports.web}/login`,
      timeout: 60_000,
      reuseExistingServer: false,
    },
  ],
});
