import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { YEAR_STYLES } from "../src/lib/design-language";
import { YEARS } from "../src/lib/years";

// Site chrome and account pages in the shared design language (#190), at phone width: no sideways scroll,
// every interactive target 44px tall, text at least 12px, nothing animated under reduced motion.
// Needs the demo data: SEED_DEMO_DATA=true npm run db:seed (with STORAGE_DRIVER=local).
if (!process.env.DATABASE_URL) {
  try {
    process.loadEnvFile(".env");
  } catch {
    // No .env file: the connection below fails with a clear error.
  }
}

const DEMO_EMAIL = "demo.student@example.com"; // from the demo seed; its password hash is copied
const PASSWORD = "demo-student-password";

// The two projects (desktop, phone) run at the same time, so each signs in as its own fresh student.
test.describe.configure({ mode: "serial" });

const emailFor = (isMobile: boolean) => `chrome-design-${isMobile ? "phone" : "desktop"}@example.com`;

async function withDb<T>(work: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

test.beforeEach(async ({ isMobile }) => {
  await withDb(async (client) => {
    await client.query(`DELETE FROM users WHERE email = $1`, [emailFor(isMobile)]);
    await client.query(
      `INSERT INTO users (email, name, password_hash, role, email_confirmed_at, created_at, updated_at)
       SELECT $1, 'Design Tester', password_hash, 'student', now(), now(), now() FROM users WHERE email = $2`,
      [emailFor(isMobile), DEMO_EMAIL],
    );
  });
});

test.afterEach(async ({ isMobile }) => {
  await withDb((client) => client.query(`DELETE FROM users WHERE email = $1`, [emailFor(isMobile)]));
});

async function signIn(page: Page, isMobile: boolean) {
  const octet = () => randomBytes(1)[0];
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}` });
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(emailFor(isMobile));
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/");
}

// Every visible link, button and field of the whole page (header and footer included, an open dialog,
// sheet or menu too) under 44px tall, and every own text under 12px. Visually hidden things (the skip
// link) are 1px wide and skipped; nothing else is.
async function problems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    document.querySelectorAll<HTMLElement>("a, button, input, select, textarea, [role=menuitem]").forEach((el) => {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (r.width <= 1 || r.height <= 0 || style.visibility === "hidden" || (el as HTMLInputElement).type === "hidden") return;
      if (r.height < 43.5) out.push(`${el.innerText || el.getAttribute("aria-label") || el.tagName} ${Math.round(r.height)}`);
    });
    document.querySelectorAll<HTMLElement>("body *").forEach((el) => {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? "").trim());
      if (own && el.getBoundingClientRect().width > 1 && parseFloat(getComputedStyle(el).fontSize) < 12) {
        out.push(`tiny: ${(el.textContent ?? "").slice(0, 20)}`);
      }
    });
    return out;
  });
}

async function expectPhoneOk(page: Page, label: string) {
  // A short settle instead of "networkidle": the sign-in dialog keeps no request open, but a failed sign-in may still be answering.
  await page.waitForTimeout(400);
  expect(await problems(page), label).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth), `${label}: sideways scroll`).toBe(390);
}

test.describe("phone", () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(!isMobile, "phone layout");
  });
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test("home header and footer fit the screen, with the menu closed and open", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("contentinfo")).toContainText("Independent student project");
    await expectPhoneOk(page, "menu closed");
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
    await expectPhoneOk(page, "menu open");
  });

  test("the account menu fits the screen", async ({ page, isMobile }) => {
    await signIn(page, isMobile);
    await page.getByRole("button", { name: "Design Tester" }).click();
    await expect(page.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
    await expectPhoneOk(page, "account menu");
  });

  test("the 404 page fits the screen", async ({ page }) => {
    await page.goto("/no-such-page");
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await expectPhoneOk(page, "404");
  });

  for (const [name, path, ready] of [
    ["sign-in", "/sign-in", "Welcome back"],
    ["sign-up", "/sign-up", "Create your account"],
    ["check-email", "/sign-up/check-email", "Check your inbox"],
    ["confirm-email (unusable link)", "/confirm-email", "This link can't be used"],
  ] as const) {
    test(`${name} fits the screen`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: ready })).toBeVisible();
      await expectPhoneOk(page, name);
    });
  }

  test("sign-in with the password shown and with an error fits the screen", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill("nobody@example.com");
    await page.getByLabel("Password", { exact: true }).fill("wrong-password-1");
    await page.getByRole("button", { name: "Show password" }).click();
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expectPhoneOk(page, "sign-in with error");
  });

  test("the sign-in dialog fits the screen", async ({ page }) => {
    await page.goto("/exams");
    await page.getByRole("button", { name: /^Save / }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectPhoneOk(page, "sign-in dialog");
  });
});

test("the chrome and account pages do not animate under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const running = () =>
    page.evaluate(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
      return document
        .getAnimations()
        .filter((a) => a.playState === "running" && (a.effect?.getComputedTiming().iterations ?? 1) === Infinity)
        .map((a) => (a as CSSAnimation).animationName ?? a.id);
    });
  for (const path of ["/no-such-page", "/sign-in", "/sign-up", "/confirm-email"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(await running(), path).toEqual([]);
  }
  await page.goto("/exams");
  await page.getByRole("button", { name: /^Save / }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await running(), "sign-in dialog").toEqual([]);
});

test("the account pages share the four year colours from the design language", async ({ page, isMobile }) => {
  test.skip(isMobile, "the brand panel is hidden on a phone");
  await page.goto("/sign-in");
  const panel = page.getByTestId("auth-panel");
  await expect(panel).toBeVisible();
  const bars = panel.locator("span.rounded-full");
  await expect(bars).toHaveCount(YEARS.length);
  for (const [index, year] of YEARS.entries()) {
    const classes = ((await bars.nth(index).getAttribute("class")) ?? "").split(/\s+/);
    for (const token of YEAR_STYLES[year].solid.split(" ")) expect(classes, token).toContain(token);
  }
});
