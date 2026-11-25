import { test, expect } from "@playwright/test";
import { siteConfig } from "../../packages/site-config/src/index";

test("waitlist saves interest with retry and duplicate feedback without promising mail", async ({
  page,
}) => {
  await page.goto("/waitlist");
  await expect(page).toHaveTitle(`Waitlist — ${siteConfig.brand.name}`);
  if (!siteConfig.widgets.waitlist) {
    await expect(page.getByText("Waitlist registration is currently closed.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Join waitlist" })).toHaveCount(0);
    return;
  }
  const email = `waitlist-page-${crypto.randomUUID()}@example.test`;
  await page.getByLabel("Email address").fill(email);
  await page.route(
    "**/api/waitlist",
    (route) => route.fulfill({ status: 503, json: { error: "Unavailable" } }),
    { times: 1 },
  );
  await page.getByRole("button", { name: "Join waitlist" }).click();
  await expect(page.getByRole("alert")).toContainText("Please try again");
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/waitlist") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Join waitlist" }).click();
  expect((await saved).status()).toBe(201);
  await expect(page.getByRole("status")).toHaveText(
    "Your interest has been recorded. No email was sent.",
  );
  await page.reload();
  await page.getByLabel("Email address").fill(email);
  const repeated = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/waitlist") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Join waitlist" }).click();
  expect((await repeated).status()).toBe(200);
  await expect(page.getByRole("status")).toContainText("No email was sent");
});

test("public roadmap labels examples, adapts to narrow screens and reaches waitlist", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/roadmap");
  await expect(page).toHaveTitle(`Roadmap — ${siteConfig.brand.name}`);
  await expect(page.getByText("This is a template example.", { exact: false })).toBeVisible();
  for (const name of ["Planned", "In progress", "Shipped"])
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("link", { name: "Register your interest" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/waitlist");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(siteConfig.brand.name);
});
