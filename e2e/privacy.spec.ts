import { expect, test } from "@playwright/test";

// The public Privacy page and its footer link (#225).
test("the footer leads to the Privacy page from site pages", async ({ page }) => {
  for (const path of ["/exams", "/no-such-page", "/"]) {
    await page.goto(path);
    const footer = page.getByRole("contentinfo");
    await expect(footer, path).toContainText("Independent student project. Not an official Lebanese University website.");
    await expect(footer.getByRole("link", { name: "Privacy" }), path).toBeVisible();
  }
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }).click();
  await expect(page).toHaveURL("/privacy");
  await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
});

test("the Privacy page says what is collected and what is not, and is indexable", async ({ page }) => {
  const response = await page.goto("/privacy");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(/^Privacy\b.*UniMate/);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator("main#main")).toHaveCount(1);

  const main = page.getByRole("main");
  for (const text of [
    "Browsing and downloading never need an account.",
    "The pages you view",
    "The files you open or download",
    "Searches that found nothing",
    "Actions such as saving a file or marking it as done",
    "Your type of device and your browser",
    "without cookies or stored ids",
    "never your email or your name",
    "may be linked to that id",
    "Nothing is recorded on the admin pages.",
    "no session recording",
    "PostHog",
    "servers in the EU",
  ]) {
    await expect(main).toContainText(text);
  }
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`fits the screen, with readable text and a 44px footer link (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto("/privacy");
      const layout = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        smallest: Math.min(
          ...[...document.querySelectorAll("main *, footer *")].map((el) => parseFloat(getComputedStyle(el).fontSize)),
        ),
      }));
      expect(layout.overflow).toBe(0);
      expect(layout.smallest).toBeGreaterThanOrEqual(12);
      const box = await page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
    });
  }
});
