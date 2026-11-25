import { test, expect } from "@playwright/test";

test("dashboard shortcuts open the named section and retain it after reload", async ({ page }) => {
  const origin = process.env.SAAS_SITE_URL!;
  const response = await page.request.post(`${origin}/api/auth/sign-up/email`, {
    headers: { Origin: origin, "CF-Connecting-IP": crypto.randomUUID() },
    data: {
      name: "Shortcut acceptance",
      email: `shortcut-${crypto.randomUUID()}@example.test`,
      password: "Shortcut-fixture-7381!",
    },
  });
  expect(response.ok()).toBe(true);
  for (const [name, tab, label] of [
    ["API keys Create or revoke", "api-keys", "API Keys"],
    ["Files Upload & manage", "files", "Files"],
    ["Usage Usage history", "usage", "Usage"],
  ]) {
    await page.goto("/dashboard");
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(
      (url) => url.pathname === "/settings" && url.searchParams.get("tab") === tab,
    );
    await expect(page.getByRole("tab", { name: label, exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await page.reload();
    await expect(page.getByRole("tab", { name: label, exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await page.goBack();
    await expect(page).toHaveURL((url) => url.pathname === "/dashboard");
  }
});
