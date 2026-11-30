import { expect, test } from "@playwright/test";

// Needs the demo data: SEED_DEMO_DATA=true npm run db:seed
// The test server runs without NEXT_PUBLIC_POSTHOG_KEY (only Vercel Production has it), so analytics
// must be completely inert: no request to the /ingest proxy or to PostHog, in any journey.
test("browsing, searching and opening the reader send nothing to /ingest or PostHog when no key is set", async ({ page }) => {
  const urls: string[] = [];
  page.on("request", (request) => urls.push(request.url()));

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Find any course, exam or lecture." })).toBeVisible();
  await page.goto("/exams");
  await expect(page.getByRole("heading", { name: "Previous exams" })).toBeVisible();
  await page.goto("/search?q=algorithms");
  await expect(page.getByRole("heading", { name: "Search", level: 1 })).toBeVisible();
  await page.goto("/courses/DEMO401");
  await page.getByRole("link", { name: /Sample lecture 1/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample lecture 1" })).toBeVisible();
  await expect(page.getByRole("button", { name: "More actions" })).toBeVisible();

  // The browser SDK would load when the page is idle (a few seconds at most), so give it that long.
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(5000);
  expect(urls.filter((url) => /\/ingest|posthog/i.test(url))).toEqual([]);
});

// `skipTrailingSlashRedirect` (needed by the PostHog proxy) is global, so the config redirects
// trailing-slash addresses itself: site pages must behave as before.
test("a site address with a trailing slash still redirects to the one without, keeping its query", async ({ request }) => {
  for (const [from, to] of [
    ["/exams/?semester=1", "/exams?semester=1"],
    ["/years/1/", "/years/1"],
    ["/courses/DEMO301/", "/courses/DEMO301"],
  ]) {
    const response = await request.get(from, { maxRedirects: 0 });
    expect(response.status(), from).toBe(308);
    const location = new URL(response.headers().location, "http://localhost").pathname + new URL(response.headers().location, "http://localhost").search;
    expect(location, from).toBe(to);
  }
});
