import { expect, test } from "@playwright/test";
import { sql, checkout, provider } from "../integration/helpers";

test("administrator search, pagination, details, confirmation and recoverable errors", async ({
  page,
  request,
}) => {
  test.setTimeout(60_000);
  await page.context().setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
  const email = `admin-browser-${crypto.randomUUID()}@example.test`;
  await page.goto("/signup");
  await expect(page.getByRole("button", { name: "Create account", exact: true })).toBeEnabled();
  await page.getByLabel("Name", { exact: true }).fill("Admin Browser");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("Browser-acceptance-7381!");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
  const session = await (await page.request.get("/api/session")).json();
  await sql(`UPDATE "user" SET role='admin' WHERE id='${session.user.id}'`);
  const prefix = `admin-fixture-${crypto.randomUUID()}`;
  for (let i = 0; i < 12; i++) {
    const response = await request.post(
      `${process.env.SAAS_SITE_URL ?? "http://localhost:3100"}/api/auth/sign-up/email`,
      {
        headers: {
          Origin: process.env.SAAS_SITE_URL ?? "http://localhost:3100",
          "CF-Connecting-IP": crypto.randomUUID(),
        },
        data: {
          name: `Fixture ${String(i).padStart(2, "0")}`,
          email: `${prefix}-${i}@example.test`,
          password: "Browser-acceptance-7381!",
        },
      },
    );
    expect(response.ok()).toBe(true);
  }
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Operations");
  await page.goto("/admin/users");
  await page.getByLabel("Search accounts", { exact: true }).fill(prefix);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const rows = page.getByRole("table", { name: "Accounts", exact: true }).locator("tbody tr");
  await expect(rows).toHaveCount(10);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(rows).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  await expect(page.getByText("Page 2", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(rows).toHaveCount(10);
  await page.getByLabel("Role", { exact: true }).selectOption("admin");
  await expect(page.getByText("No accounts match these filters.")).toBeVisible();
  await page.getByLabel("Role", { exact: true }).selectOption("all");
  await expect(rows).toHaveCount(10);
  await rows.first().getByRole("button", { name: "View", exact: true }).click();
  const detail = page.getByLabel("Account details", { exact: true });
  await expect(detail.getByText("Unverified", { exact: true })).toBeVisible();
  await expect(detail.getByRole("button", { name: "Apply action", exact: true })).toBeDisabled();
  await detail.getByLabel("Account action", { exact: true }).selectOption("ban");
  await detail.getByLabel("Ban reason", { exact: true }).fill("Browser acceptance fixture");
  await detail.getByRole("checkbox").check();
  await detail.getByRole("button", { name: "Apply action", exact: true }).click();
  await expect(detail.getByRole("status")).toHaveText(
    "Account updated. Existing sessions were revoked.",
  );
  await expect(detail.getByText("user / Banned", { exact: true })).toBeVisible();
  await page.screenshot({
    path: `${process.env.SEXTANT_TEST_RUN}/admin-management.png`,
    fullPage: true,
  });
  await detail.getByLabel("Account action", { exact: true }).selectOption("unban");
  await detail.getByRole("checkbox").check();
  await detail.getByRole("button", { name: "Apply action", exact: true }).click();
  await expect(detail.getByText("user / Active", { exact: true })).toBeVisible();
  await detail.getByRole("button", { name: "Close details", exact: true }).click();
  await page.route(
    "**/api/admin/users?**",
    (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "Temporary fixture outage" }),
      }),
    { times: 1 },
  );
  await page.getByLabel("Status", { exact: true }).selectOption("active");
  await expect(page.getByRole("alert")).toContainText("Temporary fixture outage");
  await page.getByRole("button", { name: "Retry search", exact: true }).click();
  await expect(rows).toHaveCount(10);
  await page.getByLabel("Search accounts", { exact: true }).fill(`missing-${crypto.randomUUID()}`);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("No accounts match these filters.")).toBeVisible();
});

test("an administrator reconciles an alert before explicitly replaying it", async ({ page }) => {
  test.setTimeout(60000);
  const origin = process.env.SAAS_SITE_URL ?? "http://localhost:3100";
  await page.context().setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
  await page.goto("/signup");
  await expect(page.getByRole("button", { name: "Create account", exact: true })).toBeEnabled();
  await page.getByLabel("Name", { exact: true }).fill("Alert Operator");
  await page
    .getByLabel("Email", { exact: true })
    .fill(`alerts-${crypto.randomUUID()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill("Browser-acceptance-7381!");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
  const session = await (await page.request.get("/api/session")).json();
  const account = {
    userId: session.user.id as string,
    headers: {
      Cookie: (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join("; "),
      Origin: origin,
      "Content-Type": "application/json",
      "CF-Connecting-IP": crypto.randomUUID(),
    },
  };
  await sql(`UPDATE "user" SET role='admin' WHERE id='${account.userId}'`);
  const order = await checkout(account);
  const payment = await provider(`complete/${order.sessionId}`, { deliver: false });
  await fetch("http://127.0.0.1:3404/control", {
    method: "POST",
    body: JSON.stringify({ mode: "ambiguous", reference: payment.paymentIntentId }),
  });
  try {
    await provider(`complete/${order.sessionId}`, {});
    await expect
      .poll(
        async () =>
          (
            await sql(
              `SELECT a.status FROM payment_alert a JOIN settled_payment p ON p.id=a.id WHERE p.order_id='${order.orderId}'`,
            )
          )[0]?.status,
        { timeout: 20000 },
      )
      .toBe("failed");
  } finally {
    await fetch("http://127.0.0.1:3404/control", {
      method: "POST",
      body: JSON.stringify({ mode: "success" }),
    });
  }
  await page.goto("/admin");
  await expect(page.getByRole("link", { name: /Payment alerts/ })).toBeVisible();
  await page.goto("/admin/billing/alerts");
  const retry = page.getByRole("button", { name: "Retry alert", exact: true });
  await expect(retry).toBeDisabled();
  await page
    .getByRole("checkbox", {
      name: "I checked the channel. Retrying may send a duplicate message.",
    })
    .check();
  await expect(retry).toBeEnabled();
  await page.route(
    "**/api/admin/payment-alerts/retry",
    (route) => route.fulfill({ status: 503, body: "{}" }),
    { times: 1 },
  );
  await retry.click();
  await expect(page.getByRole("alert")).toContainText("Retry unavailable");
  await retry.click();
  await expect(page.getByText("No failed payment alerts.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("No failed payment alerts.")).toBeVisible();
  await expect
    .poll(
      async () =>
        (
          await sql(
            `SELECT a.status FROM payment_alert a JOIN settled_payment p ON p.id=a.id WHERE p.order_id='${order.orderId}'`,
          )
        )[0]?.status,
      { timeout: 20000 },
    )
    .toBe("sent");
  await page.screenshot({
    path: `${process.env.SEXTANT_TEST_RUN}/payment-alerts-admin.png`,
    fullPage: true,
  });
});

test("keyboard navigation, settlement drill-down and read-only keys in both themes", async ({
  page,
}) => {
  test.setTimeout(60000);
  const origin = process.env.SAAS_SITE_URL ?? "http://localhost:3100";
  const email = `investigate-${crypto.randomUUID()}@example.test`;
  const headers = {
    Origin: origin,
    "Content-Type": "application/json",
    "CF-Connecting-IP": crypto.randomUUID(),
  };
  const signup = await page.request.post("/api/auth/sign-up/email", {
    headers,
    data: { name: "Support operator", email, password: "Browser-acceptance-7381!" },
  });
  expect(signup.ok()).toBe(true);
  const account = {
    userId: (await signup.json()).user.id,
    headers: {
      ...headers,
      Cookie: (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join("; "),
    },
  };
  await sql(`UPDATE "user" SET role='admin' WHERE id='${account.userId}'`);
  const order = await checkout(account);
  await provider(`complete/${order.sessionId}`, {});
  await page.goto("/admin/users");
  await page.getByLabel("Search accounts").fill(email);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page
    .getByRole("row")
    .filter({ hasText: email })
    .getByRole("link", { name: "Orders" })
    .click();
  await expect(page.getByRole("table", { name: "Orders" })).toContainText("granted");
  await page.getByRole("button", { name: "Inspect" }).click();
  await expect(page.getByRole("dialog")).toContainText(order.orderId);
  await page.getByRole("link", { name: "View order ledger" }).click();
  await expect(page.getByRole("table", { name: "Credit ledger" })).toContainText("purchase");
  await page.keyboard.press("Control+k");
  await page.getByLabel("Find a section").fill("Agent keys");
  await page.keyboard.press("Enter");
  await page.getByLabel("Key name").fill("Test reader");
  await page.getByRole("checkbox", { name: "Orders" }).check();
  await page.getByRole("button", { name: "Create key" }).click();
  await page.getByRole("button", { name: "Dismiss" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByText("Revoked", { exact: true })).toBeVisible();
  for (const theme of ["light", "dark"]) {
    await page.evaluate((mode) => localStorage.setItem("sextant-theme", mode), theme);
    await page.setViewportSize(
      theme === "dark" ? { width: 390, height: 844 } : { width: 1366, height: 840 },
    );
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Operations");
    await expect(page.getByText("Contracted List MRR")).toBeVisible();
    await expect(page.getByLabel("Operational attention")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(
      theme === "dark",
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: `${process.env.SEXTANT_TEST_RUN}/overview-${theme}.png` });
    await page.goto(`/admin?view=orders&q=${order.orderId}`);
    await expect(page.getByRole("table", { name: "Orders" })).toContainText("granted");
    expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(
      theme === "dark",
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: `${process.env.SEXTANT_TEST_RUN}/orders-${theme}.png` });
  }
});
