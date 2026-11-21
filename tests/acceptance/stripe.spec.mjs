import { test, expect } from "@playwright/test";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { rootEnv, local, saas, revision, writeJson } from "../../scripts/local-paths.mjs";
const execute = promisify(execFile);
const env = rootEnv();
const Stripe = createRequire(resolve(saas, "package.json"))("stripe");
if (!/^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY ?? ""))
  throw new Error("Only Stripe test keys are accepted");
const stripe = new Stripe(env.STRIPE_SECRET_KEY);
const directory = process.env.SEXTANT_ACCEPTANCE_RUN;
const delay = (milliseconds) => new Promise((done) => setTimeout(done, milliseconds));
async function query(sql) {
  const { stdout } = await execute(
    process.platform === "win32" ? "pnpm.cmd" : "pnpm",
    [
      "--filter",
      "@sextant/saas",
      "exec",
      "wrangler",
      "d1",
      "execute",
      "DB",
      "--remote",
      "--config",
      resolve(local, "staging/saas.json"),
      "--command",
      sql,
      "--json",
    ],
    { encoding: "utf8" },
  );
  return JSON.parse(stdout.slice(stdout.search(/\[\s*\{/)));
}
async function state(page) {
  return page.request.get("/api/entitlement").then((response) => response.json());
}
async function signup(page, label) {
  const fixture = {
    email: `sextant-${label}-${Date.now()}@example.test`,
    password: randomBytes(18).toString("base64url"),
  };
  await page.goto(env.STAGING_CONTENT_SITE_URL);
  await page.getByRole("link", { name: "Open app", exact: true }).click();
  await page.locator('a[href="/signup"]').first().click();
  await expect(page.getByRole("button", { name: "Create account", exact: true })).toBeEnabled();
  await page.getByLabel("Name", { exact: true }).fill("Sextant Sandbox Acceptance");
  await page.getByLabel("Email", { exact: true }).fill(fixture.email);
  await page.getByLabel("Password", { exact: true }).fill(fixture.password);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
  const session = await page.request.get("/api/session").then((response) => response.json());
  writeJson(resolve(directory, `private-${label}-fixture.json`), {
    ...fixture,
    userId: session.user.id,
    cookies: await page.context().cookies(),
  });
  return { userId: session.user.id, email: fixture.email };
}
async function fillIfPresent(page, selector, value) {
  for (const frame of page.frames()) {
    const input = frame.locator(selector).first();
    if (await input.isVisible().catch(() => false)) {
      await input.fill(value);
      return true;
    }
  }
  return false;
}
async function pay(page, label, button, amount) {
  await page.goto("/pricing");
  await page.getByRole("button", { name: button, exact: true }).click({ noWaitAfter: true });
  await page.waitForURL(/checkout\.stripe\.com/, {
    timeout: 60_000,
    waitUntil: "domcontentloaded",
  });
  await page.waitForLoadState("domcontentloaded");
  await expect(
    page.getByText(new RegExp(`(?:US)?\\${amount.replace(".", "\\.")}`)).first(),
  ).toBeVisible();
  await page.screenshot({ path: resolve(directory, `${label}-checkout.png`), fullPage: true });
  // Only Stripe's published sandbox card is entered, through hosted Checkout.
  await expect
    .poll(async () =>
      fillIfPresent(
        page,
        'input[name="cardNumber"],input[name="number"],input[autocomplete="cc-number"]',
        "4242424242424242",
      ),
    )
    .toBe(true);
  await fillIfPresent(
    page,
    'input[name="cardExpiry"],input[name="expiry"],input[autocomplete="cc-exp"]',
    "1230",
  );
  await fillIfPresent(
    page,
    'input[name="cardCvc"],input[name="cvc"],input[autocomplete="cc-csc"]',
    "123",
  );
  await fillIfPresent(
    page,
    'input[name="billingName"],input[name="name"],input[autocomplete="cc-name"]',
    "Sextant Acceptance",
  );
  for (const frame of page.frames()) {
    const linkOptIn = frame.locator('input[name="linkOptIn"]');
    if (await linkOptIn.isVisible().catch(() => false)) await linkOptIn.setChecked(false);
    const country = frame.locator('select[name="billingCountry"],select[name="country"]').first();
    if (await country.isVisible().catch(() => false)) await country.selectOption("US");
  }
  await fillIfPresent(page, 'input[name="billingAddressLine1"]', "123 Test Street");
  await fillIfPresent(page, 'input[name="billingLocality"]', "San Francisco");
  await fillIfPresent(
    page,
    'input[name="billingPostalCode"],input[name="postalCode"],input[autocomplete="postal-code"]',
    "94107",
  );
  let submitted = false;
  for (const frame of page.frames()) {
    const submit = frame.getByRole("button", { name: /^(Pay|Subscribe)/ }).last();
    if (await submit.isVisible().catch(() => false)) {
      await submit.click({ noWaitAfter: true });
      submitted = true;
      break;
    }
  }
  expect(submitted).toBe(true);
  await page.waitForURL(/\/dashboard\?order=/, { timeout: 120_000, waitUntil: "domcontentloaded" });
  const orderId = new URL(page.url()).searchParams.get("order");
  await expect(page.getByRole("status")).toHaveText("Payment confirmed");
  const rows = await query(`SELECT checkout_session_id FROM billing_order WHERE id='${orderId}'`);
  const session = await stripe.checkout.sessions.retrieve(rows[0].results[0].checkout_session_id);
  expect(session.livemode).toBe(false);
  expect(session.payment_status).toBe("paid");
  await page.screenshot({ path: resolve(directory, `${label}-confirmed.png`), fullPage: true });
  return { orderId, session };
}
async function consume(page, count) {
  for (let i = 0; i < count;) {
    const response = await page.request.post("/api/credits/consume", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
    });
    if (response.status() === 429) {
      await delay(Math.min(Number(response.headers()["retry-after"] ?? 2) * 1000 + 500, 60_000));
      continue;
    }
    expect(response.status()).toBe(200);
    i++;
  }
}
async function snapshot(page, fixture, label) {
  const data = await query(
    `SELECT id,product_code,amount_cents,currency,credits,status,checkout_session_id,customer_id,subscription_id FROM billing_order WHERE user_id='${fixture.userId}'; SELECT id,amount,kind,source_key,order_id,balance_after,debt_after,created_at FROM credit_ledger WHERE user_id='${fixture.userId}' ORDER BY created_at; SELECT p.* FROM settled_payment p JOIN billing_order o ON o.id=p.order_id WHERE o.user_id='${fixture.userId}'; SELECT id,type,processed_at FROM stripe_event ORDER BY processed_at DESC LIMIT 100`,
  );
  writeJson(resolve(directory, `${label}-reconciliation.json`), {
    revision: revision(),
    userId: fixture.userId,
    entitlement: await state(page),
    database: data,
  });
}
async function advance(clockId, timestamp) {
  // Attaching an existing customer initializes the clock asynchronously.
  await expect
    .poll(async () => (await stripe.testHelpers.testClocks.retrieve(clockId)).status, {
      timeout: 120_000,
      intervals: [1000, 2000, 3000],
    })
    .toBe("ready");
  await stripe.testHelpers.testClocks.advance(clockId, { frozen_time: timestamp });
  await expect
    .poll(async () => (await stripe.testHelpers.testClocks.retrieve(clockId)).status, {
      timeout: 120_000,
      intervals: [1000, 2000, 3000],
    })
    .toBe("ready");
}

test.beforeAll(async () => {
  const health = await fetch(`${env.STAGING_SAAS_SITE_URL}/api/health`).then((response) =>
    response.json(),
  );
  expect(health.environment).toBe("staging");
  expect(health.revision).toBe(revision());
});

test("real USD 9 checkout, signed settlement, spend, partial/full refund and spent-credit debt", async ({
  page,
}) => {
  const fixture = await signup(page, "pack");
  const { orderId, session } = await pay(page, "pack", "Buy credits", "$9.00");
  await expect.poll(async () => (await state(page)).credits).toBe(110);
  await page.getByRole("button", { name: "Run action", exact: true }).click();
  await expect(page.getByTestId("credit-balance")).toHaveText("109");
  await consume(page, 10);
  expect((await state(page)).credits).toBe(99);
  const partial = await stripe.refunds.create({
    payment_intent: session.payment_intent,
    amount: 450,
  });
  await expect.poll(async () => (await state(page)).credits).toBe(49);
  const full = await stripe.refunds.create({ payment_intent: session.payment_intent });
  await expect
    .poll(async () => {
      const item = await state(page);
      return { credits: item.credits, debt: item.creditDebt };
    })
    .toEqual({ credits: 0, debt: 1 });
  await page.reload();
  await expect(page.getByRole("status")).toHaveText("Refunded");
  await expect(
    page
      .getByRole("table", { name: "Credit ledger", exact: true })
      .getByText("refund", { exact: true }),
  ).toHaveCount(2);
  await snapshot(page, fixture, "pack");
  writeJson(resolve(directory, "pack-result.json"), {
    passed: true,
    orderId,
    checkoutSessionId: session.id,
    paymentIntentId: session.payment_intent,
    refundIds: [partial.id, full.id],
    initialCredits: 10,
    purchaseCredits: 100,
    consumed: 11,
    finalCredits: 0,
    creditDebt: 1,
  });
});

test("real USD 19 subscription checkout, first invoice, test-clock renewal/failure, portal, cancellation and replay", async ({
  page,
}) => {
  const fixture = await signup(page, "pro");
  const { orderId, session } = await pay(page, "pro", "Subscribe", "$19.00");
  await expect
    .poll(async () => {
      const item = await state(page);
      return { credits: item.credits, plan: item.plan };
    })
    .toEqual({ credits: 1010, plan: "pro" });
  await page.getByRole("button", { name: "Run action", exact: true }).click();
  await expect(page.getByTestId("credit-balance")).toHaveText("1009");
  await page.getByRole("button", { name: "Manage billing", exact: true }).click();
  await page.waitForURL(/billing\.stripe\.com/);
  await expect(page.getByText("Sextant Pro", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Cancel subscription", exact: true })).toBeVisible();
  await page.screenshot({ path: resolve(directory, "pro-portal.png"), fullPage: true });
  await page.goto(`/dashboard?order=${orderId}`);
  let subscription = await stripe.subscriptions.retrieve(session.subscription);
  const clock = await stripe.testHelpers.testClocks.create({
    customer: session.customer,
    frozen_time: Math.floor(Date.now() / 1000) + 2,
    name: "Sextant staging subscription acceptance",
  });
  writeJson(resolve(directory, "pro-clock.json"), {
    clockId: clock.id,
    customerId: session.customer,
    subscriptionId: subscription.id,
  });
  await advance(clock.id, subscription.items.data[0].current_period_end + 1);
  const renewed = await stripe.subscriptions.retrieve(subscription.id);
  await advance(clock.id, subscription.items.data[0].current_period_end + 3700);
  await expect.poll(async () => (await state(page)).credits, { timeout: 120_000 }).toBe(2009);
  const current = await stripe.subscriptions.retrieve(subscription.id);
  await stripe.subscriptions.update(subscription.id, {
    cancel_at: current.items.data[0].current_period_end,
  });
  await expect
    .poll(async () => {
      const rows = await query(
        `SELECT cancel_at_period_end FROM billing_subscription WHERE id='${subscription.id}'`,
      );
      return rows[0].results[0]?.cancel_at_period_end;
    })
    .toBe(1);
  await expect.poll(async () => (await state(page)).plan).toBe("pro");
  await stripe.subscriptions.update(subscription.id, { cancel_at: "" });
  const method = await stripe.paymentMethods.attach("pm_card_chargeCustomerFail", {
    customer: session.customer,
  });
  await stripe.subscriptions.update(subscription.id, { default_payment_method: method.id });
  subscription = await stripe.subscriptions.retrieve(subscription.id);
  await advance(clock.id, subscription.items.data[0].current_period_end + 1);
  await advance(clock.id, subscription.items.data[0].current_period_end + 3700);
  await expect.poll(async () => (await state(page)).status, { timeout: 120_000 }).toBe("past_due");
  expect((await state(page)).credits).toBe(2009);
  const failed = await stripe.invoices.list({
    subscription: subscription.id,
    status: "open",
    limit: 10,
  });
  expect(
    failed.data.some((invoice) => invoice.amount_paid === 0 && invoice.amount_remaining === 1900),
  ).toBe(true);
  await stripe.subscriptions.cancel(subscription.id);
  await expect
    .poll(async () => {
      const item = await state(page);
      return { credits: item.credits, plan: item.plan, status: item.status };
    })
    .toEqual({ credits: 2009, plan: null, status: "canceled" });
  const old = (
    await stripe.events.list({ type: "customer.subscription.created", limit: 100 })
  ).data.find((event) => event.data.object.id === subscription.id);
  if (!old) throw new Error("Created subscription event missing for real delivery replay");
  await execute(
    "stripe",
    ["events", "resend", old.id, "--webhook-endpoint", env.STAGING_STRIPE_WEBHOOK_ID],
    { env: { ...process.env, STRIPE_API_KEY: env.STRIPE_SECRET_KEY } },
  );
  await expect.poll(async () => (await state(page)).status).toBe("canceled");
  await snapshot(page, fixture, "pro");
  writeJson(resolve(directory, "pro-result.json"), {
    passed: true,
    orderId,
    checkoutSessionId: session.id,
    subscriptionId: subscription.id,
    firstInvoiceId: session.invoice,
    renewalInvoiceId: renewed.latest_invoice,
    failedInvoiceIds: failed.data.map((item) => item.id),
    replayEventId: old.id,
    scheduledCancellationObserved: true,
    scheduledCancellationMode: "timestamp",
    clockId: clock.id,
    initialCredits: 10,
    firstGrant: 1000,
    renewalGrant: 1000,
    consumed: 1,
    finalCredits: 2009,
    finalStatus: "canceled",
  });
});
