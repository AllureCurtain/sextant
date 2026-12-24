import { expect, test } from "@playwright/test";
import { sql } from "../integration/helpers";
import { waitForSignupForm } from "./helpers/signup-navigation";

test("admin mints a redemption code, member redeems it into FIFO credit lots, duplicate claim fails, and admin revokes it", async ({
  browser,
  page,
  baseURL,
}) => {
  test.setTimeout(60_000);
  const origin = baseURL ?? process.env.SAAS_SITE_URL ?? "http://localhost:3100";
  const artifactDir = process.env.SEXTANT_TEST_RUN ?? "test-results";
  await page.context().setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });

  // 1. Register and promote an administrator in the primary browser context.
  const adminEmail = `redemption-admin-${crypto.randomUUID()}@example.test`;
  await page.goto("/signup");
  await waitForSignupForm(page);
  await page.getByLabel("Name", { exact: true }).fill("Redemption Admin");
  await page.getByLabel("Email", { exact: true }).fill(adminEmail);
  await page.getByLabel("Password", { exact: true }).fill("Browser-acceptance-7381!");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
  const session = await (await page.request.get("/api/session")).json();
  await sql(`UPDATE "user" SET role='admin' WHERE id='${session.user.id}'`);

  // 2. Mint a bounded redemption code from /admin/credits/redemptions.
  await page.goto("/admin/credits/redemptions");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Redemption codes");

  await page.getByRole("button", { name: "Create code", exact: true }).click();
  const createDialog = page.getByRole("dialog");
  await expect(createDialog).toBeVisible();
  await createDialog.getByLabel("Campaign name").fill("Launch Promo");
  await createDialog.getByLabel("Credits per claim").fill("25");
  await createDialog.getByLabel("Max total claims").fill("5");
  await createDialog.getByLabel("Max per user").fill("1");
  await createDialog.getByLabel("Lot TTL (days, optional)").fill("30");
  await createDialog.getByRole("button", { name: "Mint code", exact: true }).click();

  const reveal = page.getByTestId("redemption-code-reveal");
  await expect(reveal).toBeVisible();
  const rawCode = (await reveal.locator("code").innerText()).trim();
  expect(rawCode).toMatch(/^SXT-[A-Z0-9-]+$/);

  const table = page.getByRole("table", { name: "Redemption codes" });
  await expect(table).toContainText("Launch Promo");
  await expect(table).not.toContainText(rawCode);

  await reveal.getByRole("button", { name: "Dismiss", exact: true }).click();
  await expect(reveal).toBeHidden();

  // 3. Sign up a regular member in an isolated browser context and redeem the code.
  const memberContext = await browser.newContext({
    baseURL: origin,
    extraHTTPHeaders: { "CF-Connecting-IP": crypto.randomUUID() },
  });
  try {
    const memberPage = await memberContext.newPage();
    const memberEmail = `redemption-member-${crypto.randomUUID()}@example.test`;
    await memberPage.goto("/signup");
    await waitForSignupForm(memberPage);
    await memberPage.getByLabel("Name", { exact: true }).fill("Redemption Member");
    await memberPage.getByLabel("Email", { exact: true }).fill(memberEmail);
    await memberPage.getByLabel("Password", { exact: true }).fill("Browser-acceptance-7381!");
    await memberPage.getByRole("button", { name: "Create account", exact: true }).click();
    await memberPage.waitForURL(/\/dashboard/);

    await expect(memberPage.getByTestId("credit-balance")).toHaveText("10");
    await expect(memberPage.getByRole("heading", { name: "Credit lots" })).toBeVisible();
    await expect(memberPage.getByText(/10\s*\/\s*10/)).toBeVisible();

    await expect(memberPage.getByRole("heading", { name: "Redeem code" })).toBeVisible();
    await memberPage.getByLabel("Redemption code").fill(rawCode);
    await memberPage.getByRole("button", { name: "Redeem", exact: true }).click();

    await expect(memberPage.getByTestId("redeem-success")).toBeVisible();
    await expect(memberPage.getByTestId("credit-balance")).toHaveText("35");
    await expect(memberPage.getByText("Redemption", { exact: true }).first()).toBeVisible();
    await expect(memberPage.getByText(/25\s*\/\s*25/)).toBeVisible();
    await expect(memberPage.getByText(/(?:29|30)\s*d/i).first()).toBeVisible();
    await expect(memberPage.getByText("Recent redemptions")).toBeVisible();
    await expect(memberPage.getByRole("listitem").getByText("Launch Promo")).toBeVisible();
    await memberPage.screenshot({
      path: `${process.env.SEXTANT_TEST_RUN}/redemptions-member-dashboard.png`,
      fullPage: true,
    });

    // Re-submitting the same code exceeds maxPerUser=1 and returns a generic error.
    await memberPage.getByLabel("Redemption code").fill(rawCode);
    await memberPage.getByRole("button", { name: "Redeem", exact: true }).click();
    await expect(memberPage.getByRole("alert")).toContainText(
      "Invalid or unavailable redemption code",
    );
    await expect(memberPage.getByTestId("credit-balance")).toHaveText("35");

    // Credit lots are also surfaced on /settings?tab=usage.
    await memberPage.goto("/settings?tab=usage");
    await expect(memberPage.getByRole("heading", { name: "Credit lots" })).toBeVisible();
    await expect(memberPage.getByText(/25\s*\/\s*25/)).toBeVisible();
  } finally {
    await memberContext.close();
  }

  // 4. Verify claim count incremented and revoke the campaign via Radix AlertDialog.
  await page.reload();
  const promoRow = table.locator("tbody tr", { hasText: "Launch Promo" });
  await expect(promoRow).toBeVisible();
  await expect(promoRow).toContainText(/1\s*\/\s*5/);

  await promoRow.getByRole("button", { name: "Revoke", exact: true }).click();
  const confirmDialog = page.getByRole("alertdialog");
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole("button", { name: "Revoke code", exact: true }).click();
  await expect(promoRow.getByText("Revoked", { exact: true })).toBeVisible();

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({
    path: `${artifactDir}/redemptions-admin.png`,
    fullPage: true,
  });
});
