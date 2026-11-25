import { expect, test } from "@playwright/test";

test("key creation, lifetime, copy fallback, dismissal and revocation remain clear", async ({
  page,
}) => {
  await page.context().setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          throw new Error("Permission denied");
        },
      },
      configurable: true,
    });
  });
  await page.goto("/signup");
  await expect(page.getByRole("button", { name: "Create account", exact: true })).toBeEnabled();
  await page.getByLabel("Name", { exact: true }).fill("Key Owner");
  await page.getByLabel("Email", { exact: true }).fill(`keys-${crypto.randomUUID()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill("Browser-acceptance-7381!");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
  await page.goto("/settings?tab=api-keys");
  await page.getByLabel("Key name").fill("Acceptance key");
  await page.getByRole("button", { name: "Create key", exact: true }).click();
  await expect(page.getByRole("button", { name: "Dismiss key" })).toBeVisible();
  const keyPanel = page.getByText("New key — copy it now, it won't be shown again").locator("..");
  const secret = await keyPanel.locator("code").innerText();
  await page.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Copy failed. Select and copy");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async () => {} },
      configurable: true,
    });
  });
  await page.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Key copied.");
  const table = page.getByRole("table", { name: "API keys", exact: true });
  await expect(table.getByRole("columnheader", { name: "Expires" })).toBeVisible();
  await expect(table.locator("tbody tr").first().locator("td").nth(4)).toHaveText("Never");
  await expect(table).not.toContainText(secret);
  await page.getByRole("button", { name: "Dismiss key" }).click();
  await expect(page.getByText(secret, { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Dismiss key" })).toHaveCount(0);
  await expect(table).toContainText("Acceptance key");
  await page.getByRole("button", { name: "Revoke", exact: true }).click();
  await expect(table).toContainText("Revoked");
  await page.context().clearCookies();
  const response = await page.request.post("/api/credits/consume", {
    headers: { Authorization: `Bearer ${secret}`, "Idempotency-Key": crypto.randomUUID() },
  });
  expect(response.status()).toBe(401);
});
