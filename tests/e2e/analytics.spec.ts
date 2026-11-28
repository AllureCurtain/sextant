import { siteConfig } from "../../packages/site-config/src/index";
import { expect, test, type Page } from "@playwright/test";

const provider = process.env.SEXTANT_ANALYTICS_TEST || "none";
const external =
  /^https:\/\/(?:static\.cloudflareinsights\.com|www\.googletagmanager\.com|www\.clarity\.ms|analytics\.example\.test)\//;
type Fixture = { loaded: number; events: unknown[]; options?: Record<string, unknown> };
type FixtureWindow = Window & {
  __analyticsFixture?: Fixture;
  dataLayer?: Array<ArrayLike<unknown>>;
};

async function intercept(page: Page, blocked = false, gate?: Promise<void>) {
  let requests = 0;
  await page.route(external, async (route) => {
    requests++;
    if (blocked) return route.abort();
    await gate;
    await route.fulfill({
      contentType: "application/javascript",
      body: `
      window.__analyticsFixture = { loaded: 1, events: [] };
      const fixture = window.__analyticsFixture;
      if (window.plausible) {
        fixture.options = { ...window.plausible.o };
        const transform = window.plausible.o.transformRequest;
        fixture.transformed = transform({ u: "https://example.test/reset?token=private#secret", r: "https://other.test/path?email=private" });
        window.plausible = (...args) => fixture.events.push(args);
      }
      window.umami = { track: (payload) => { fixture.events.push(payload); return Promise.resolve(); } };
    `,
    });
  });
  return () => requests;
}

async function events(page: Page) {
  return page.evaluate((name) => {
    const win = window as FixtureWindow;
    return name === "google"
      ? (win.dataLayer ?? []).map((item) => Array.from(item)).filter((item) => item[0] === "event")
      : (win.__analyticsFixture?.events ?? []);
  }, provider);
}

for (const app of ["saas", "content"] as const) {
  test(`${app}: ${provider} opt-in and sanitized navigation`, async ({ page }) => {
    const requests = await intercept(page);
    const origin = app === "saas" ? process.env.SAAS_SITE_URL! : process.env.CONTENT_SITE_URL!;
    const initial = app === "saas" ? "/pricing" : "/";
    await page.goto(`${origin}${initial}?token=private-person@example.test#secret`);
    await expect(page.locator("main").first()).toBeVisible();
    if (provider === "none" || (app === "content" && !siteConfig.widgets.contentAnalytics)) {
      await page.waitForLoadState("networkidle");
      await expect(page.locator("script[data-sextant-analytics]")).toHaveCount(0);
      expect(requests()).toBe(0);
      return;
    }
    await expect(page.locator(`script[data-sextant-analytics="${provider}"]`)).toHaveCount(1);
    await expect
      .poll(() => page.evaluate(() => (window as FixtureWindow).__analyticsFixture?.loaded))
      .toBe(1);
    const script = page.locator("script[data-sextant-analytics]");
    await expect(script).toHaveAttribute("referrerpolicy", "no-referrer");
    if (provider === "cloudflare") {
      expect(JSON.parse((await script.getAttribute("data-cf-beacon"))!)).toEqual({
        token: "a".repeat(32),
        spa: true,
      });
    } else if (provider === "umami") {
      await expect(script).toHaveAttribute("data-auto-track", "false");
      await expect(script).toHaveAttribute(
        "data-website-id",
        "00000000-0000-4000-8000-000000000001",
      );
    } else if (provider === "google") {
      const config = await page.evaluate(() =>
        (window as FixtureWindow).dataLayer
          ?.map((item) => Array.from(item))
          .find((item) => item[0] === "config"),
      );
      expect(config?.[2]).toMatchObject({
        send_page_view: false,
        allow_google_signals: false,
        page_location: `${origin}${initial}`,
      });
    } else if (provider === "plausible") {
      const fixture = await page.evaluate(() => (window as FixtureWindow).__analyticsFixture);
      expect(fixture?.options).toMatchObject({
        autoCapturePageviews: false,
        formSubmissions: false,
        outboundLinks: false,
      });
      expect(fixture).toMatchObject({
        transformed: { u: "https://example.test/reset", r: "https://other.test" },
      });
    }
    const manual = ["google", "umami", "plausible"].includes(provider);
    if (manual) {
      await expect.poll(async () => (await events(page)).length).toBe(1);
      expect(JSON.stringify(await events(page))).not.toMatch(
        /private-person|token=|#secret|email|user_id/,
      );
      expect(JSON.stringify(await events(page))).toContain(initial);
    }
    if (app === "saas") {
      await page.getByRole("link", { name: "Blog", exact: true }).first().click();
      await expect(page).toHaveURL((url) => url.origin === origin && url.pathname === "/blog");
      await expect(script).toHaveCount(1);
      expect(requests()).toBe(1);
      if (manual) {
        await expect.poll(async () => (await events(page)).length).toBe(2);
        await page.evaluate(() =>
          window.history.replaceState(null, "", "/blog?token=next-secret#hidden"),
        );
        await expect(page).toHaveURL(/next-secret/);
        expect((await events(page)).length).toBe(2);
        await page.goBack();
        await expect(page).toHaveURL(/\/pricing/);
        await expect.poll(async () => (await events(page)).length).toBe(3);
        expect(JSON.stringify(await events(page))).not.toMatch(
          /private-person|next-secret|token=|#secret/,
        );
      }
    } else {
      await page.getByRole("link", { name: "Topics", exact: true }).click();
      await expect(page).toHaveURL(`${origin}/keywords/`);
      await expect(page.locator("script[data-sextant-analytics]")).toHaveCount(1);
      await expect.poll(() => requests()).toBe(2);
      if (manual) await expect.poll(async () => (await events(page)).length).toBe(1);
    }
  });
}

test("blocked analytics script leaves SaaS navigation usable", async ({ page }) => {
  test.skip(provider === "none", "No provider is configured");
  await intercept(page, true);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/pricing");
  await page.getByRole("link", { name: "Blog", exact: true }).first().click();
  await expect(page).toHaveURL((url) => url.pathname === "/blog");
  expect(errors).toEqual([]);
});

test("delayed manual provider keeps route attribution without duplicate initialization", async ({
  page,
}) => {
  test.skip(!["google", "umami", "plausible"].includes(provider), "Provider owns its pageviews");
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const requests = await intercept(page, false, gate);
  try {
    await page.goto("/pricing?token=delayed-secret", { waitUntil: "domcontentloaded" });
    await expect(page.locator("script[data-sextant-analytics]")).toHaveCount(1);
    await expect.poll(() => requests()).toBe(1);
    await page.getByRole("link", { name: "Blog", exact: true }).first().click();
    await expect(page).toHaveURL((url) => url.pathname === "/blog");
    release();
    await expect.poll(async () => (await events(page)).length).toBe(2);
    const payloads = await events(page);
    expect(JSON.stringify(payloads[0])).toContain("/pricing");
    expect(JSON.stringify(payloads[1])).toContain("/blog");
    expect(JSON.stringify(payloads)).not.toContain("delayed-secret");
    expect(requests()).toBe(1);
  } finally {
    release();
  }
});
