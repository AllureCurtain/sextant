import { expect, type Page } from "@playwright/test";

export async function waitForSignupForm(page: Page) {
  await page.waitForURL(
    new URL("/signup", process.env.SAAS_SITE_URL ?? "http://localhost:3100").href,
  );
  // The router updates its URL before a lazy route component has mounted.
  // Use the existing action budget for navigation, then assert form readiness.
  await page.getByLabel("Name", { exact: true }).waitFor({ state: "visible" });
  await expect(page.getByRole("button", { name: "Create account", exact: true })).toBeEnabled();
}
