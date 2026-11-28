import { expect, test, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { emit, provider, sql } from "../integration/helpers";

test.skip(!process.env.SEXTANT_POSTHOG_ACCEPTANCE_FILE, "Dedicated real Cloud project only");

type Capture = {
  event: string;
  distinct_id: string;
  uuid: string;
  properties: Record<string, unknown>;
};
async function api(page: Page, path: string, body?: unknown, key?: string) {
  return page.evaluate(
    async ({ path, body, key }) => {
      const response = await fetch(`/api/${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(key ? { "Idempotency-Key": key } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: response.status, body: await response.json() };
    },
    { path, body, key },
  );
}

test("real PostHog journey creates evidence for provider-side identity and funnel verification", async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  const fixture = JSON.parse(readFileSync(process.env.SEXTANT_POSTHOG_ACCEPTANCE_FILE!, "utf8"));
  const startedAt = new Date().toISOString();
  const captured: Capture[] = [];
  const accepted: string[] = [];
  const failures: string[] = [];
  const captureUrl = fixture.host + "/i/v0/e/";
  const ip = crypto.randomUUID();
  // Only reserved application origins are proxied; real PostHog uses normal TLS/CORS.
  for (const [origin, local] of [
    [process.env.SAAS_SITE_URL!, "http://localhost:3100"],
    [process.env.CONTENT_SITE_URL!, "http://localhost:4322"],
  ]) {
    await context.route(`${origin}/**`, async (route) => {
      const url = new URL(route.request().url());
      const headers = await route.request().allHeaders();
      headers["cf-connecting-ip"] = ip;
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
  page.on("request", (request) => {
    if (request.url() !== captureUrl || request.method() !== "POST") return;
    const { event, distinct_id, uuid, properties } = request.postDataJSON();
    captured.push({ event, distinct_id, uuid, properties });
  });
  page.on("response", (response) => {
    if (response.url() !== captureUrl || response.request().method() !== "POST") return;
    if (response.ok()) accepted.push(response.request().postDataJSON().uuid);
    else failures.push(`HTTP ${response.status()}`);
    console.log({ event: response.request().postDataJSON().event, status: response.status() });
  });
  page.on("requestfailed", (request) => {
    if (request.url() === captureUrl) {
      failures.push(request.failure()?.errorText ?? "Failed");
      console.log({
        captureFailure: request.failure()?.errorText,
        event: request.postDataJSON()?.event,
      });
    }
  });
  await page.goto(
    process.env.CONTENT_SITE_URL! +
      "/guides/content-site-and-product-blog/?token=private@example.test#private",
  );
  await expect(page.getByRole("button", { name: "Allow analytics" })).toBeVisible();
  expect(captured).toHaveLength(0);
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect.poll(() => accepted.length, { timeout: 10_000 }).toBe(1);
  const anonymousId = captured[0].distinct_id;
  await page.locator("a[data-product-entry]").click();
  await expect(page).toHaveURL((url) => url.origin === process.env.SAAS_SITE_URL && !url.hash);
  expect(captured.filter((event) => event.properties.surface === "product")).toHaveLength(0);
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect
    .poll(() =>
      captured.some((e) => e.properties.surface === "product" && e.distinct_id === anonymousId),
    )
    .toBe(true);
  await page.locator('a[href="/signup"]').first().click();
  await page.getByLabel("Name", { exact: true }).fill("Synthetic Cloud Acceptance");
  await page.getByLabel("Email", { exact: true }).fill(`cloud-${crypto.randomUUID()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill("Cloud-acceptance-password-123!");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  const session = await api(page, "session");
  expect(session.status).toBe(200);
  const userId = session.body.user.id as string;
  await expect
    .poll(() => captured.some((e) => e.event === "$identify" && e.distinct_id === `user:${userId}`))
    .toBe(true);
  await page.goto("/playground");
  await page
    .getByLabel("Source or question", { exact: true })
    .fill("Synthetic private acceptance source");
  await page.getByRole("button", { name: "Generate · 1 credit", exact: true }).click();
  await expect(page.getByText("summarize · succeeded", { exact: true })).toBeVisible({
    timeout: 20_000,
  });
  const key = crypto.randomUUID();
  const checkout = await api(page, "checkout", { productCode: "pro" }, key);
  expect(checkout.status).toBe(200);
  const sessionId = new URL(checkout.body.url).pathname.split("/").at(-1)!;
  const resumed = await api(page, "checkout", { productCode: "pro" }, key);
  expect(resumed.body.orderId).toBe(checkout.body.orderId);
  await sql(`UPDATE billing_order SET credits=0 WHERE id='${checkout.body.orderId}'`);
  await emit("checkout.session.completed", sessionId);
  const paid = await provider(`complete/${sessionId}`, { deliver: false });
  await emit("invoice.paid", paid.invoiceId);
  await Promise.all(
    Array.from({ length: 3 }, () => emit("invoice.payment_succeeded", paid.invoiceId)),
  );
  await expect
    .poll(
      async () => (await sql(`SELECT id FROM analytics_event WHERE user_id='${userId}'`)).length,
    )
    .toBe(5);
  await page.getByRole("button", { name: "Change preference" }).click();
  await page.getByRole("button", { name: "Keep analytics off" }).click();
  await expect(page.getByRole("complementary", { name: "Analytics preferences" })).toContainText(
    "Product analytics off",
  );
  const afterRevocation = captured.length;
  const revokedAt = new Date().toISOString();
  await provider(`renew/${paid.subscriptionId}`, {});
  await page.reload();
  await expect(page.getByRole("complementary", { name: "Analytics preferences" })).toContainText(
    "Product analytics off",
  );
  expect(captured).toHaveLength(afterRevocation);
  const claims = await sql(`SELECT id FROM analytics_event WHERE user_id='${userId}'`);
  expect(claims).toHaveLength(5);
  expect(JSON.stringify(captured)).not.toMatch(
    /private@example|private acceptance|Synthetic Cloud|@example|token=|#private/,
  );
  writeFileSync(
    resolve(process.env.SEXTANT_TEST_RUN!, "posthog-live-browser.json"),
    JSON.stringify(
      {
        projectId: fixture.project_id,
        host: fixture.host,
        startedAt,
        completedAt: new Date().toISOString(),
        anonymousId,
        userId,
        campaign: "two-app-content-ownership",
        revokedAt,
        captured,
        accepted,
        failures,
        claims,
        checks: {
          noCaptureBeforeConsent: true,
          separateOriginConsent: true,
          handoff: true,
          signup: true,
          usefulResult: true,
          checkoutRetry: true,
          repeatedSignedPayment: true,
          zeroCreditSubscription: true,
          revokedRenewal: true,
          noCaptureAfterRevocation: true,
        },
        providerVerification:
          "Pending: HTTP acceptance and local claims do not prove PostHog storage, identity merge or funnel results",
      },
      null,
      2,
    ),
    { mode: 0o600 },
  );
  // Navigation may cancel the browser response after ingestion. Verify saved UUIDs
  // in the real project; response counts alone are not a storage acceptance gate.
  await context.unrouteAll({ behavior: "wait" });
});
