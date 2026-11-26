import { expect, test } from "@playwright/test";
import { capabilities, siteConfig } from "../../packages/site-config/src/index";
import { commerce } from "../../apps/saas/src/config/commerce";

test.skip(
  process.env.SEXTANT_CAPABILITY_TEST !== "true",
  "Focused public-configuration acceptance",
);
test("a fresh visitor sees only enabled modules, authenticates and follows business navigation", async ({
  page,
}) => {
  await page.setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
  await page.route("https://fonts.googleapis.com/**", (route) => route.abort());
  await page.goto("/");
  if (siteConfig.homepage === "product")
    await expect(
      page.getByRole("heading", { name: siteConfig.brand.tagline, exact: true }),
    ).toBeVisible();
  if (!capabilities.billing) await expect(page.locator('a[href="/pricing"]')).toHaveCount(0);
  await page.goto("/signup");
  await page.getByLabel("Name", { exact: true }).fill("Preset Visitor");
  await page
    .getByLabel("Email", { exact: true })
    .fill(`preset-${crypto.randomUUID()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill("Preset-password-7381!");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
  if (!capabilities.credits) await expect(page.getByTestId("credit-balance")).toHaveCount(0);
  else await expect(page.getByTestId("credit-balance")).toHaveText(String(commerce.signupCredits));
  if (!capabilities.billing)
    await expect(page.getByRole("button", { name: "Manage billing", exact: true })).toHaveCount(0);
  if (!capabilities.ai) await expect(page.locator('a[href="/playground"]')).toHaveCount(0);
  await page.goto("/settings?tab=files");
  if (!capabilities.files) {
    await expect(page.getByRole("tab", { name: "Files", exact: true })).toHaveCount(0);
    await expect(page.getByRole("tab", { name: "Profile", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  }
  const custom = siteConfig.navigation.app.find((item) => item.to && item.audience !== "admin");
  if (custom?.to) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page
      .getByRole("navigation", { name: "App navigation", exact: true })
      .getByRole("link", { name: custom.label, exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(custom.to.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
  if (!capabilities.ai) expect((await page.request.get("/playground")).status()).toBe(404);
  if (!capabilities.billing) expect((await page.request.get("/pricing")).status()).toBe(404);
  if (capabilities.ai && process.env.SEXTANT_MISSING_AI === "true") {
    await page.goto("/playground");
    await expect(page.getByText("AI is unavailable.", { exact: false })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Generate · 1 credit", exact: true }),
    ).toBeDisabled();
  }
});
