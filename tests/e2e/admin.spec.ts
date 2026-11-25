import { expect, test } from "@playwright/test";
import { sql } from "../integration/helpers";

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
  await page.getByLabel("Search accounts", { exact: true }).fill(prefix);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const rows = page.getByRole("table", { name: "Accounts", exact: true }).locator("tbody tr");
  await expect(rows).toHaveCount(10);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(rows).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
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
