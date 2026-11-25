import { expect, test } from "@playwright/test";
import { sql, checkout, provider } from "../integration/helpers";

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
  await fetch("http://127.0.0.1:3404/control", {
    method: "POST",
    body: JSON.stringify({ mode: "ambiguous" }),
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
    )
    .toBe("sent");
  await page.screenshot({
    path: `${process.env.SEXTANT_TEST_RUN}/payment-alerts-admin.png`,
    fullPage: true,
  });
});
