import { expect, test } from "@playwright/test";
import { capabilities } from "../../packages/site-config/src/index";
import { commerce } from "../../apps/saas/src/config/commerce";

test.afterEach(async ({ page }) => {
  // Let configuration handlers finish before the browser context is torn down.
  await page.unrouteAll({ behavior: "wait" });
});

for (const mode of ["unconfigured", "missing-prices", "configured"]) {
  test(`pricing availability: ${mode} preserves free signup and gates purchases`, async ({
    page,
  }) => {
    test.skip(!capabilities.billing || !commerce.products.some((p) => p.active));
    await page.route("https://fonts.googleapis.com/**", (route) => route.abort());
    await page.route("**/api/config", async (route) => {
      const response = await route.fetch();
      const config = await response.json();
      await route.fulfill({
        json: {
          ...config,
          stripe: mode !== "unconfigured",
          ...(mode === "missing-prices" ? { prices: {} } : {}),
        },
      });
    });
    await page.goto("/pricing");
    const buttons = page.getByRole("button", {
      name: mode === "missing-prices" ? "Unavailable" : /^Sign up &/,
    });
    await expect(buttons).toHaveCount(commerce.products.filter((p) => p.active).length);
    for (const button of await buttons.all()) {
      if (mode === "configured") await expect(button).toBeEnabled();
      else await expect(button).toBeDisabled();
    }
    if (mode === "unconfigured")
      await expect(page.getByRole("status")).toContainText("Paid plans are currently unavailable");
    await page.getByRole("link", { name: "Sign up free", exact: true }).click();
    await expect(page).toHaveURL(/\/signup$/);
    await expect(page.getByRole("button", { name: "Create account", exact: true })).toBeEnabled();
  });
}
