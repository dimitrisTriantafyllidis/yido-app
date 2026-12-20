import fs from "node:fs";
import { test, expect, type APIRequestContext, type Page } from "@playwright/test";

/**
 * The main customer journey, in order, as one person (backlog §4). Each step depends on the one
 * before, so the file runs serially. It runs once per project: desktop and a 390 px phone.
 */
test.describe.configure({ mode: "serial" });

const PASSWORD = "Test1234!";
const TITLE = "Ελένη & Νίκος";
const HEADLINE = "Ελένη και Νίκος 2027";
const WELCOME = "Νέο κείμενο μετά τη δημοσίευση";

let page: Page;
let email: string;
let eventUrl: string;
let invitationPath: string;

async function latestMail(request: APIRequestContext, to: string) {
  let html = "";
  await expect
    .poll(
      async () => {
        const res = await request.get(`${process.env.E2E_INBOX_URL ?? "http://localhost:8025"}/api/messages?to=${encodeURIComponent(to)}`);
        html = (await res.json())[0]?.html ?? "";
        return html.length;
      },
      { message: `an email to ${to}`, timeout: 30_000 }
    )
    .toBeGreaterThan(0);
  return html;
}

/** The page must fit the screen: sideways scrolling on a phone is a bug. */
async function expectNoSidewaysScroll(p: Page) {
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${p.url()} is wider than the screen`).toBeLessThanOrEqual(0);
}

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test.beforeAll(async ({ browser }, info) => {
  email = `e2e-${info.project.name}-${Date.now()}@example.com`;
  page = await browser.newPage(info.project.use);
});

test.afterAll(async () => {
  await page.close();
});

test("signs up, verifies the email and signs in", async ({ request }) => {
  await page.goto("/register");
  await page.getByRole("button", { name: "Μόνο απαραίτητα" }).click();
  await page.getByPlaceholder("Μαρία", { exact: true }).fill("Ελένη");
  await page.getByPlaceholder("Παπαδοπούλου").fill("Δοκιμή");
  await page.getByPlaceholder("you@example.com").fill(email);
  await page.locator('input[type="password"]').nth(0).fill(PASSWORD);
  await page.locator('input[type="password"]').nth(1).fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "Δημιουργία λογαριασμού" }).click();
  await expect(page.getByRole("heading", { name: "Ελέγξτε το email σας" })).toBeVisible();

  // Signing in before opening the link is refused, with the reason.
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Σύνδεση", exact: true }).click();
  await expect(page.getByText("Επιβεβαιώστε πρώτα το email σας")).toBeVisible();

  const link = /href="([^"]+)"/.exec(await latestMail(request, email))?.[1].replaceAll("&amp;", "&");
  expect(link).toContain("/verify-email");
  await page.goto(link!);
  await expect(page.getByText("Το email επιβεβαιώθηκε.")).toBeVisible();

  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Σύνδεση", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("creates an event on the Free package", async () => {
  await page.getByRole("button", { name: "Νέα εκδήλωση" }).first().click();
  const form = page.locator("form");
  await form.getByPlaceholder("π.χ. Γάμος Μαρίας & Γιώργου").fill(TITLE);
  await form.locator('input[type="datetime-local"]').fill(`${inDays(200)}T18:00`);
  await form.getByRole("button", { name: "Δημιουργία" }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText(TITLE).filter({ visible: true }).first()).toBeVisible();
  await expectNoSidewaysScroll(page);

  const settings = page.locator('a[href^="/dashboard/events/"]:not([href$="/editor"])').filter({ visible: true });
  eventUrl = (await settings.first().getAttribute("href"))!;
  await page.goto(`${eventUrl}/pricing`);
  await expect(page.getByText("Τρέχον πακέτο")).toBeVisible();
});

test("picks a template, edits it and publishes", async () => {
  await page.goto(`${eventUrl}/editor`);
  await page.getByRole("button", { name: /Επιλογή προτύπου .*Minimal/i }).first().click();
  const title = page.getByPlaceholder("π.χ. Μαρία & Γιώργος");
  await expect(title).toBeVisible();
  await title.fill(HEADLINE);
  await page.getByRole("button", { name: "Αποθήκευση", exact: true }).click();
  await expect(page.getByText("Αποθηκεύτηκε")).toBeVisible();
  await page.getByRole("button", { name: "Δημοσίευση", exact: true }).click();
  const open = page.getByRole("link", { name: "Άνοιγμα" });
  await expect(open).toBeVisible();
  invitationPath = (await open.getAttribute("href"))!;
  expect(invitationPath).toMatch(/^\/e\//);
});

test("edits the published invitation and publishes again without losing anything", async () => {
  await page.reload();
  await expect(page.getByPlaceholder("π.χ. Μαρία & Γιώργος")).toHaveValue(HEADLINE);
  await page.getByPlaceholder("Το μήνυμα πρόσκλησης…").fill(WELCOME);
  const published = page.waitForResponse((r) => r.url().endsWith("/invitation/publish"));
  await page.getByRole("button", { name: "Ανανέωση", exact: true }).click();
  expect((await published).ok()).toBe(true);
});

test("a guest answers without an account and changes the answer later", async ({ browser }, info) => {
  const context = await browser.newContext(info.project.use);
  const guest = await context.newPage();
  await guest.goto(invitationPath);
  await expect(guest.getByText(HEADLINE).first()).toBeVisible();
  await expect(guest.getByText(WELCOME).first()).toBeVisible();
  await expectNoSidewaysScroll(guest);

  await guest.getByPlaceholder("Ονοματεπώνυμο").fill("Γιάννης Καλεσμένος");
  await guest.getByRole("button", { name: "Θα παραστώ" }).click();
  await expect(guest.getByText("τα βλέπουν μόνο οι διοργανωτές")).toBeVisible();
  await guest.getByRole("button", { name: "Αποστολή" }).click();
  await expect(guest.getByRole("button", { name: "Αλλαγή απάντησης" })).toBeVisible();

  // Comes back later on the same device and can no longer make it.
  await guest.reload();
  await guest.getByRole("button", { name: "Αλλαγή απάντησης" }).click();
  await expect(guest.getByPlaceholder("Ονοματεπώνυμο")).toHaveValue("Γιάννης Καλεσμένος");
  await guest.getByRole("button", { name: "Δεν μπορώ" }).click();
  await guest.getByRole("button", { name: "Αποστολή" }).click();
  await expect(guest.getByRole("button", { name: "Αλλαγή απάντησης" })).toBeVisible();
  await context.close();

  // The host sees one answer, the latest.
  const eventId = eventUrl.split("/").pop();
  const res = await page.request.get(`${process.env.E2E_API_URL ?? "http://localhost:5000"}/api/v1/events/${eventId}/rsvps`);
  const answers = await res.json();
  expect(answers).toHaveLength(1);
  expect(answers[0].attendingReception).toBe(false);
  await page.goto(`${eventUrl}/rsvps`);
  await expect(page.getByText("Γιάννης Καλεσμένος").filter({ visible: true }).first()).toBeVisible();
});

test("imports guests from a file, skipping the bad rows", async () => {
  await page.goto(`${eventUrl}/guests`);
  await page.getByRole("button", { name: "Εισαγωγή Excel/CSV" }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "guests.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Όνομα;Επώνυμο;Email;Συνοδοί;Ομάδα\n" +
        "Άννα;Κ;anna@example.com;2;Φίλοι\n" +
        "Πέτρος;Λ;not-an-email;0;\n" +
        "Κώστας;Μ;;0;Φίλοι\n"
    ),
  });
  await expect(page.getByText("is not a valid email address")).toBeVisible();
  await page.getByRole("button", { name: "Εισαγωγή 2 καλεσμένων" }).click();
  await expect(page.getByText("Άννα Κ").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Κώστας Μ").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Πέτρος Λ")).toHaveCount(0);
});

test("buys Silver, then upgrades to Gold for the difference", async ({ request }) => {
  await page.goto(`${eventUrl}/pricing`);
  const card = (name: string) => page.locator("article").filter({ has: page.getByRole("heading", { name }) });
  const dialog = page.getByRole("dialog", { name: /Silver|Gold/ });

  await card("Silver").getByRole("button", { name: "Επιλογή" }).click();
  await expect(dialog.getByText("49,00")).toHaveCount(2); // total and pay button
  await expectNoSidewaysScroll(page);
  await dialog.getByRole("button", { name: /Πληρωμή/ }).click();
  await expect(dialog).toBeVisible(); // both consents are required
  for (const box of [/όρους χρήσης/, /υπαναχώρησης/]) await dialog.getByRole("checkbox", { name: box }).check();
  await dialog.getByRole("button", { name: /Πληρωμή/ }).click();
  await expect(page).toHaveURL(/checkout=success/);
  await expect(card("Silver").getByRole("button", { name: "Τρέχον πακέτο" })).toBeVisible();

  await expect(card("Gold").getByText("Πληρώνετε μόνο τη διαφορά: 70€")).toBeVisible();
  await card("Gold").getByRole("button", { name: "Αναβάθμιση" }).click();
  await expect(dialog.getByRole("button", { name: /Πληρωμή 70,00/ })).toBeVisible();
  for (const box of [/όρους χρήσης/, /υπαναχώρησης/]) await dialog.getByRole("checkbox", { name: box }).check();

  // A business that wants an invoice needs a real tax number.
  await dialog.getByRole("checkbox", { name: /τιμολόγιο/ }).check();
  await dialog.getByLabel("Επωνυμία").fill("Δοκιμή ΙΚΕ");
  await dialog.getByLabel("ΔΟΥ").fill("Α' Αθηνών");
  await dialog.getByLabel("Διεύθυνση, ΤΚ, πόλη").fill("Σταδίου 1, 10562 Αθήνα");
  await dialog.getByLabel("ΑΦΜ").fill("123456789");
  await dialog.getByRole("button", { name: /Πληρωμή/ }).click();
  await expect(dialog.getByRole("alert")).toContainText("ΑΦΜ");
  await dialog.getByLabel("ΑΦΜ").fill("094014201");
  await dialog.getByRole("button", { name: /Πληρωμή/ }).click();
  await expect(card("Gold").getByRole("button", { name: "Τρέχον πακέτο" })).toBeVisible();

  await expect.poll(async () => await latestMail(request, email)).toContain("Πακέτο Gold");
});

test("exports the guest list to Excel on Gold", async () => {
  await page.goto(`${eventUrl}/guests`);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Εξαγωγή Excel" }).click();
  const file = await (await download).path();
  // .xlsx files are zip archives.
  expect(fs.readFileSync(file).subarray(0, 2).toString()).toBe("PK");
});
