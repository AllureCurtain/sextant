import { expect, test, type Page } from "@playwright/test";
import { existsSync } from "node:fs";

// Even a full export clears the upstream repository link. A missing link in
// Sextant itself must still fail the storefront tests.
const generatedProject = existsSync(new URL("../../sextant.project.json", import.meta.url));

test.skip(process.env.SEXTANT_ANALYTICS_TEST !== "posthog", "Dedicated PostHog fixture only");
test.beforeEach(async ({ context }) => {
  await context.setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
  for (const [origin, local] of [
    [process.env.SAAS_SITE_URL!, "http://localhost:3100"],
    [process.env.CONTENT_SITE_URL!, "http://localhost:4322"],
  ]) {
    await context.route(`${origin}/**`, async (route) => {
      const url = new URL(route.request().url());
      const headers = await route.request().allHeaders();
      // The isolated Worker retains its loopback origin for test-only providers.
      // Forward same-origin product requests as the reverse proxy would see them.
      if (headers.origin === process.env.SAAS_SITE_URL) headers.origin = local;
      if (headers.referer?.startsWith(process.env.SAAS_SITE_URL!))
        headers.referer = headers.referer.replace(process.env.SAAS_SITE_URL!, local);
      const response = await route.fetch({
        headers,
        url: local + url.pathname + url.search,
        maxRedirects: 0,
      });
      await route.fulfill({ response });
    });
  }
  await context.route("https://fonts.googleapis.com/**", (route) => route.abort());
});

test.afterEach(async ({ context }) => {
  await context.unrouteAll({ behavior: "wait" });
});

async function delayPreferenceWrite(page: Page) {
  // Exercise the pending-consent state before the operator's next navigation.
  await page.route(`${process.env.SAAS_SITE_URL}/api/analytics/preferences`, async (route) => {
    if (route.request().method() === "POST")
      await new Promise((resolve) => setTimeout(resolve, 500));
    await route.fallback();
  });
}

async function browserPost(page: Page, path: string, data: unknown) {
  return page.evaluate(
    async ({ path, data }) => {
      const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return { ok: response.ok, body: await response.json() };
    },
    { path, data },
  );
}

for (const surface of ["content", "product"] as const) {
  test(`${surface}: explicit opt-in, private query removal and revocation`, async ({ page }) => {
    const captured: Record<string, unknown>[] = [];
    await page.route("https://analytics.example.test/**", async (route) => {
      captured.push(route.request().postDataJSON());
      await route.fulfill({ json: { status: 1 } });
    });
    const origin =
      surface === "content" ? process.env.CONTENT_SITE_URL! : process.env.SAAS_SITE_URL!;
    await page.goto(origin + "/?token=private@example.test#secret");
    const preferences = page.getByRole("complementary", { name: "Analytics preferences" });
    await expect(preferences).toBeVisible();
    expect(captured).toHaveLength(0);
    await preferences.getByRole("button", { name: "Allow analytics" }).click();
    await expect.poll(() => captured.length).toBe(1);
    expect(JSON.stringify(captured)).not.toMatch(/private@example|token=|#secret|replay|userAgent/);
    await expect(page.locator('script[data-sextant-analytics="posthog"]')).toHaveCount(0);
    await preferences.getByRole("button", { name: "Change preference" }).click();
    await preferences.getByRole("button", { name: "Keep analytics off" }).click();
    await expect(preferences).toContainText("Product analytics off");
    await page.reload();
    await expect(preferences).toContainText("Product analytics off");
    expect(captured).toHaveLength(1);
  });
}
test("account changes reset identity and cross-tab revocation stops collection", async ({
  page,
  context,
}) => {
  const captured: Array<{ distinct_id: string; event: string }> = [];
  await context.route("https://analytics.example.test/**", async (route) => {
    captured.push(route.request().postDataJSON());
    await route.fulfill({ json: { status: 1 } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect.poll(() => captured.length).toBe(1);
  const anonymous = captured[0].distinct_id;
  const signup = await browserPost(page, "/api/auth/sign-up/email", {
    name: "Growth test",
    email: `growth-${crypto.randomUUID()}@example.test`,
    password: "Growth-test-password-123!",
  });
  expect(signup.ok, JSON.stringify(signup.body)).toBe(true);
  const user = signup.body.user;
  await page.reload();
  await expect.poll(() => captured.some((e) => e.distinct_id === `user:${user.id}`)).toBe(true);
  const second = await context.newPage();
  await second.goto("/");
  await page.getByRole("button", { name: "Change preference" }).click();
  await page.getByRole("button", { name: "Keep analytics off" }).click();
  await expect(second.getByRole("complementary", { name: "Analytics preferences" })).toContainText(
    "Product analytics off",
  );
  const signedOut = await browserPost(page, "/api/auth/sign-out", {});
  expect(signedOut.ok).toBe(true);
  await page.reload();
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect
    .poll(
      () =>
        captured.at(-1)?.distinct_id !== `user:${user.id}` &&
        captured.at(-1)?.distinct_id !== anonymous,
    )
    .toBe(true);
});

test("blocked capture leaves navigation usable", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("https://analytics.example.test/**", (route) => route.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await page.getByRole("link", { name: "Blog", exact: true }).first().click();
  await expect(page).toHaveURL((url) => url.pathname === "/blog");
  expect(errors).toEqual([]);
});

test("content click requires product consent and links signup to the original visitor", async ({
  page,
  context,
}) => {
  const captured: Array<{
    event: string;
    distinct_id: string;
    properties: Record<string, unknown>;
  }> = [];
  const handoffs: string[] = [];
  await context.route("https://analytics.example.test/**", async (route) => {
    captured.push(route.request().postDataJSON());
    await route.fulfill({ json: { status: 1 } });
  });
  page.on("request", (request) => {
    if (request.url().endsWith("/api/analytics/handoff") && request.method() === "POST")
      handoffs.push(request.postDataJSON().action);
  });
  let prepared = false;
  const releaseRedemption = Promise.withResolvers<void>();
  await context.route(process.env.SAAS_SITE_URL! + "/api/analytics/handoff", async (route) => {
    if (route.request().postDataJSON().action === "create") {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const response = await route.fetch({ url: "http://localhost:3100/api/analytics/handoff" });
      await route.fulfill({ response });
      prepared = true;
    } else {
      await releaseRedemption.promise;
      await route.fallback();
    }
  });
  await page.goto(
    process.env.CONTENT_SITE_URL! +
      "/guides/content-site-and-product-blog/?token=private@example.test",
  );
  expect(handoffs).toEqual([]);
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect.poll(() => captured.length).toBe(1);
  const anonymous = captured[0].distinct_id;
  await expect.poll(() => prepared).toBe(true);
  await page.locator("a[data-product-entry]").click();
  await expect(page).toHaveURL((url) => url.origin === process.env.SAAS_SITE_URL && !url.hash);
  await expect(page.getByRole("button", { name: "Allow analytics" })).toBeVisible();
  expect(handoffs).toEqual(["create"]);
  expect(captured.filter((event) => event.properties.surface === "product")).toHaveLength(0);
  await page.getByRole("button", { name: "Allow analytics" }).click();
  try {
    await expect.poll(() => handoffs).toEqual(["create", "redeem"]);
    // The route effect may finish its initial account read during redemption.
    await page.evaluate(() => {
      const { controller } = Reflect.get(window, "__sextantGrowth");
      controller.pageview(location.href);
    });
  } finally {
    releaseRedemption.resolve();
  }
  await expect
    .poll(() =>
      captured.some(
        (event) =>
          event.event === "$pageview" &&
          event.properties.surface === "product" &&
          event.distinct_id === anonymous,
      ),
    )
    .toBe(true);
  expect(
    captured
      .filter((event) => event.event === "$pageview" && event.properties.surface === "product")
      .map((event) => event.distinct_id),
  ).toEqual([anonymous]);
  await page.locator('a[href="/signup"]').first().click();
  await page.getByLabel("Name", { exact: true }).fill("Handoff test");
  await page
    .getByLabel("Email", { exact: true })
    .fill(`handoff-${crypto.randomUUID()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill("Handoff-test-password-123!");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect
    .poll(() =>
      captured.some(
        (event) => event.event === "$identify" && event.properties.$anon_distinct_id === anonymous,
      ),
    )
    .toBe(true);
  const identity = captured.find(
    (event) => event.event === "$identify" && event.properties.$anon_distinct_id === anonymous,
  )!;
  await expect
    .poll(async () => {
      const { events } = await (await context.request.get("http://127.0.0.1:3405/_events")).json();
      return events.some(
        (event: typeof identity) =>
          event.event === "user.signed_up" &&
          event.distinct_id === identity.distinct_id &&
          event.properties.campaign === "two-app-content-ownership",
      );
    })
    .toBe(true);
  expect(JSON.stringify(captured)).not.toContain("private@example.test");
});

test("declining product consent never redeems the content identity", async ({ page, context }) => {
  const actions: string[] = [];
  const preferences = page.getByRole("complementary", { name: "Analytics preferences" });
  await context.route("https://analytics.example.test/**", (route) =>
    route.fulfill({ json: { status: 1 } }),
  );
  page.on("request", (request) => {
    if (request.url().endsWith("/api/analytics/handoff") && request.method() === "POST")
      actions.push(request.postDataJSON().action);
  });
  await page.goto(process.env.CONTENT_SITE_URL! + "/guides/content-site-and-product-blog/");
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect(preferences.getByRole("status")).toContainText("Product analytics on");
  await page.locator("a[data-product-entry]").click();
  await page.getByRole("button", { name: "Keep analytics off" }).click();
  await expect(preferences.getByRole("status")).toContainText("Product analytics off");
  expect(actions).toEqual(["create"]);
  expect(await page.evaluate(() => document.cookie)).not.toContain("sextant_growth");
});

test("failed handoff still opens the product and uses an independent visitor", async ({
  page,
  context,
}) => {
  const captured: Array<{ distinct_id: string; properties: Record<string, unknown> }> = [];
  await context.route("https://analytics.example.test/**", async (route) => {
    captured.push(route.request().postDataJSON());
    await route.fulfill({ json: { status: 1 } });
  });
  await context.route(process.env.SAAS_SITE_URL! + "/api/analytics/handoff", (route) =>
    route.abort(),
  );
  await page.goto(process.env.CONTENT_SITE_URL! + "/guides/content-site-and-product-blog/");
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect.poll(() => captured.length).toBe(1);
  const anonymous = captured[0].distinct_id;
  await page.locator("a[data-product-entry]").click();
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect
    .poll(() =>
      captured.some(
        (event) => event.properties.surface === "product" && event.distinct_id !== anonymous,
      ),
    )
    .toBe(true);
});

for (const surface of ["content", "product"] as const) {
  test(`${surface}: template source clicks require consent, preserve navigation and omit private URLs`, async ({
    page,
    context,
  }) => {
    test.skip(generatedProject, "Sextant storefront source link");
    await delayPreferenceWrite(page);
    const captured: Array<{ event: string; properties: Record<string, unknown> }> = [];
    await context.route("https://analytics.example.test/**", async (route) => {
      captured.push(route.request().postDataJSON());
      await route.fulfill({ json: { status: 1 } });
    });
    await context.route("https://github.com/**", (route) =>
      route.fulfill({ body: "Source destination" }),
    );
    const origin =
      surface === "content" ? process.env.CONTENT_SITE_URL! : process.env.SAAS_SITE_URL!;
    const visit = () => page.goto(origin + "/?token=private@example.test#secret");
    await visit();
    const source = () => page.locator('a[data-template-action="source"]').first();
    await source().click();
    await expect(page).toHaveURL(/github.com/);
    expect(captured).toHaveLength(0);
    await visit();
    await page.getByRole("button", { name: "Allow analytics" }).click();
    await expect(page.getByRole("complementary", { name: "Analytics preferences" })).toContainText(
      "Product analytics on",
    );
    await source().click();
    await expect(page).toHaveURL(/github.com/);
    await expect
      .poll(() => captured.filter((e) => e.event === "template.source_opened").length)
      .toBe(1);
    expect(captured.find((e) => e.event === "template.source_opened")?.properties).toMatchObject({
      path: "/",
      surface,
      site_origin: origin,
    });
    expect(JSON.stringify(captured)).not.toMatch(/private@example|token=|#secret/);
    await visit();
    await page.getByRole("button", { name: "Change preference" }).click();
    await page.getByRole("button", { name: "Keep analytics off" }).click();
    await expect(page.getByRole("complementary", { name: "Analytics preferences" })).toContainText(
      "Product analytics off",
    );
    await source().click();
    await expect(page).toHaveURL(/github.com/);
    expect(captured.filter((e) => e.event === "template.source_opened")).toHaveLength(1);
  });
}

test("template setup clicks retain SPA navigation and modified source clicks open a new tab", async ({
  page,
  context,
}) => {
  test.skip(generatedProject, "Sextant storefront setup and source links");
  await delayPreferenceWrite(page);
  const events: string[] = [];
  await context.route("https://analytics.example.test/**", async (route) => {
    events.push(route.request().postDataJSON().event);
    await route.fulfill({ json: { status: 1 } });
  });
  await context.route("https://github.com/**", (route) =>
    route.fulfill({ body: "Source destination" }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect(page.getByRole("complementary", { name: "Analytics preferences" })).toContainText(
    "Product analytics on",
  );
  const popupPromise = context.waitForEvent("page");
  await page
    .locator('a[data-template-action="source"]')
    .first()
    .click({ modifiers: ["ControlOrMeta"] });
  const popup = await popupPromise;
  await expect(popup).toHaveURL(/github.com/);
  await expect(page).toHaveURL((url) => url.pathname === "/");
  await page.locator('a[data-template-action="setup"]').first().click();
  await expect(page).toHaveURL((url) => url.pathname === "/docs");
  await expect.poll(() => events.filter((e) => e === "template.setup_opened").length).toBe(1);
  expect(events.filter((e) => e === "template.source_opened")).toHaveLength(1);
  await popup.close();
});

test("expired consent does not capture template entry intent", async ({ page, context }) => {
  test.skip(generatedProject, "Sextant storefront source link");
  const events: string[] = [];
  await context.route("https://analytics.example.test/**", async (route) => {
    events.push(route.request().postDataJSON().event);
    await route.fulfill({ json: { status: 1 } });
  });
  await context.route("https://github.com/**", (route) =>
    route.fulfill({ body: "Source destination" }),
  );
  await page.goto(process.env.CONTENT_SITE_URL!);
  await page.evaluate(() =>
    localStorage.setItem(
      "sextant.analytics.v1",
      JSON.stringify({
        granted: true,
        id: crypto.randomUUID(),
        at: Date.now() - 181 * 24 * 60 * 60 * 1000,
        owner: null,
        campaign: null,
      }),
    ),
  );
  await page.reload();
  await expect(page.getByRole("button", { name: "Allow analytics" })).toBeVisible();
  await page.locator('a[data-template-action="source"]').first().click();
  await expect(page).toHaveURL(/github.com/);
  expect(events).toEqual([]);
});
