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

test("scoped read-only API key enforces least privilege and links to /docs/api", async ({
  page,
}) => {
  await page.context().setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
  await page.goto("/signup");
  await expect(page.getByRole("button", { name: "Create account", exact: true })).toBeEnabled();
  await page.getByLabel("Name", { exact: true }).fill("Scoped Key Owner");
  await page
    .getByLabel("Email", { exact: true })
    .fill(`scoped-keys-${crypto.randomUUID()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill("Browser-acceptance-7381!");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL(/\/dashboard/);

  await page.goto("/settings?tab=api-keys");
  await page.getByLabel("Key name").fill("Read-only key");

  // Uncheck ai, files, and credits so only the read scope remains selected.
  const readBox = page.getByRole("checkbox", { name: /^read\b/i });
  const aiBox = page.getByRole("checkbox", { name: /^ai\b/i });
  const filesBox = page.getByRole("checkbox", { name: /^files\b/i });
  const creditsBox = page.getByRole("checkbox", { name: /^credits\b/i });
  await expect(readBox).toBeChecked();
  await aiBox.uncheck();
  await filesBox.uncheck();
  await creditsBox.uncheck();
  await expect(readBox).toBeChecked();
  await expect(aiBox).not.toBeChecked();
  await expect(filesBox).not.toBeChecked();
  await expect(creditsBox).not.toBeChecked();

  await page.getByRole("button", { name: "Create key", exact: true }).click();
  await expect(page.getByRole("button", { name: "Dismiss key" })).toBeVisible();
  const keyPanel = page.getByText("New key — copy it now, it won't be shown again").locator("..");
  const secret = await keyPanel.locator("code").innerText();

  // Verify the API Reference link navigates to /docs/api.
  await page.getByRole("link", { name: "API Reference" }).click();
  await page.waitForURL(/\/docs\/api/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("API Reference");

  // Verify least-privilege enforcement with the bearer key (no session cookies).
  await page.context().clearCookies();
  const entitlementRes = await page.request.get("/api/entitlement", {
    headers: { Authorization: `Bearer ${secret}` },
  });
  expect(entitlementRes.status()).toBe(200);

  const consumeRes = await page.request.post("/api/credits/consume", {
    headers: { Authorization: `Bearer ${secret}`, "Idempotency-Key": crypto.randomUUID() },
  });
  expect(consumeRes.status()).toBe(403);
});
