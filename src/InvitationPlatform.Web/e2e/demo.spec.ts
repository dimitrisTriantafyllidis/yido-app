import { expect, test } from "@playwright/test";

const DEMOS = ["gamos", "vaptisi", "genethlia"];

test("the landing leads to every demo", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Δείτε Demo" }).click();
  await expect(page).toHaveURL(/\/demo$/);
  for (const slug of [...DEMOS, "portal"]) {
    await expect(page.locator(`a[href="/demo/${slug}"]`)).toBeVisible();
  }
});

for (const slug of DEMOS) {
  test(`${slug}: a visitor can try the RSVP and nothing is sent`, async ({ page }) => {
    const writes: string[] = [];
    page.on("request", (request) => {
      if (/\/api\/v1\/public\//.test(request.url())) writes.push(`${request.method()} ${request.url()}`);
    });

    await page.goto(`/demo/${slug}`);
    const name = page.getByPlaceholder("Ονοματεπώνυμο");
    const form = page.locator("form").filter({ has: name });
    await name.fill("Δοκιμαστικός Επισκέπτης");
    await form.locator('button[type="button"]').first().click();
    await expect(form.getByText("δεν αποθηκεύεται")).toBeVisible();
    await form.locator('button[type="submit"]').click();

    const change = page.getByRole("button", { name: "Αλλαγή απάντησης" });
    await expect(change).toBeVisible();
    await change.click();
    await expect(name).toHaveValue("Δοκιμαστικός Επισκέπτης");
    expect(writes).toEqual([]);

    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sideways).toBeLessThanOrEqual(0);
  });
}

test("old demo link still works and unknown demos are not found", async ({ page }) => {
  await page.goto("/demo/invitation");
  await expect(page).toHaveURL(/\/demo\/gamos$/);
  expect((await page.goto("/demo/den-yparxei"))?.status()).toBe(404);
});
