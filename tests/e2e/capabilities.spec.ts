import { expect, test, type Page } from "@playwright/test";
import { capabilities, siteConfig } from "../../packages/site-config/src/index";
import { link, mailbox } from "../auth/helpers";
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
  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: siteConfig.brand.tagline, exact: true }),
  ).toBeVisible();
  if (!capabilities.billing)
    await expect(
      page.getByText("Subscription and billing management", { exact: true }),
    ).toHaveCount(0);
  if (!capabilities.ai)
    await expect(page.getByText("AI workspace", { exact: true })).toHaveCount(0);
  await page.goto("/signup");
  await page.getByLabel("Name", { exact: true }).fill("Preset Visitor");
  const email = `preset-${crypto.randomUUID()}@example.test`;
  await page.getByLabel("Email", { exact: true }).fill(email);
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
  await page.goto("/dashboard");
  await logout(page);
  await page.goto("/dashboard");
  await page.waitForURL(/\/login/);
  await login(page, email, "Preset-password-7381!");
  await logout(page);
  await page.goto("/forgot-password");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Send reset link", exact: true }).click();
  await expect(page.getByText(/If an account exists/)).toBeVisible();
  await page.goto(link(await mailbox(email, "Reset your password")));
  await page.getByLabel("New password", { exact: true }).fill("New-preset-password-7381!");
  await page.getByLabel("Confirm password", { exact: true }).fill("New-preset-password-7381!");
  await page.getByRole("button", { name: "Set password", exact: true }).click();
  await page.waitForURL(/\/login/);
  await login(page, email, "New-preset-password-7381!");
  if (!capabilities.ai) expect((await page.request.get("/playground")).status()).toBe(404);
  if (!capabilities.billing) expect((await page.request.get("/pricing")).status()).toBe(404);
  if (capabilities.ai && process.env.SEXTANT_MISSING_AI === "true") {
    await page.goto("/playground");
    await expect(page.getByText("AI is unavailable.", { exact: false })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Generate · 1 credit", exact: true }),
    ).toBeDisabled();
  }
  if (capabilities.ai && process.env.SEXTANT_MISSING_AI !== "true") {
    await page.goto("/playground");
    await page.getByLabel("Source or question", { exact: true }).fill("Preset browser source");
    await page.getByRole("button", { name: "Generate · 1 credit", exact: true }).click();
    await expect(page.getByText("summarize · succeeded", { exact: true })).toBeVisible();
    await page.reload();
    await expect(
      page.getByText("Fixture summary: Preset browser source", { exact: true }),
    ).toBeVisible();
    expect((await page.request.get("/api/entitlement").then((r) => r.json())).credits).toBe(
      commerce.signupCredits - 1,
    );
  }
});

async function logout(page: Page) {
  await page.getByRole("button", { name: "Account menu", exact: true }).click();
  await page.getByRole("menuitem", { name: "Log out", exact: true }).click();
  await page.waitForURL(/\/$/);
}
async function login(page: Page, email: string, password: string) {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
}

for (const product of commerce.products.filter((item) => capabilities.billing && item.active)) {
  test(`configured product ${product.code} completes browser checkout`, async ({ page }) => {
    await page.setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
    await page.route("https://fonts.googleapis.com/**", (route) => route.abort());
    await page.goto("/signup");
    await page.getByLabel("Name", { exact: true }).fill("Product Buyer");
    await page
      .getByLabel("Email", { exact: true })
      .fill(`buyer-${crypto.randomUUID()}@example.test`);
    await page.getByLabel("Password", { exact: true }).fill("Preset-password-7381!");
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    await page.waitForURL(/\/dashboard/);
    await page.goto("/pricing");
    const card = page
      .getByRole("heading", { name: product.name, exact: true })
      .locator("xpath=ancestor::div[.//button][1]");
    await card.getByRole("button").click();
    await page.waitForURL(/localhost:3400\/checkout\//);
    const amount = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: product.currency,
    }).format(product.amountCents / 100);
    await page.getByRole("button", { name: `Pay ${amount}`, exact: true }).click();
    await page.waitForURL(/\/dashboard\?order=/);
    await expect(page.getByRole("status")).toHaveText("Payment confirmed", { timeout: 15000 });
    const orderId = new URL(page.url()).searchParams.get("order");
    expect(
      (await page.request.get(`/api/orders/${orderId}`).then((r) => r.json())).order,
    ).toMatchObject({
      status: "paid",
      interval: product.interval,
      currency: product.currency,
      amountCents: product.amountCents,
    });
    if (capabilities.credits)
      await expect(page.getByTestId("credit-balance")).toHaveText(
        String(commerce.signupCredits + product.credits),
      );
    else await expect(page.getByTestId("credit-balance")).toHaveCount(0);
  });
}
