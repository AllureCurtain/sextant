import { expect, test } from "@playwright/test";

test("Google button, controlled consent, callback, dashboard and logout", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Continue with Google", exact: true }).click();
  await page.waitForURL(/127\.0\.0\.1:3401\/authorize/);
  await expect(page.getByRole("heading", { name: "Controlled Google consent" })).toBeVisible();
  await page.getByRole("button", { name: "Allow test sign-in" }).click();
  await page.waitForURL(/localhost:3100\/dashboard/);
  await expect(page.getByTestId("credit-balance")).toHaveText("10");
  await page.getByRole("button", { name: "Account menu", exact: true }).click();
  const [logout] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/auth/sign-out" &&
        response.request().method() === "POST",
    ),
    page.getByRole("menuitem", { name: "Log out", exact: true }).click(),
  ]);
  expect(logout.status()).toBe(200);
  expect((await page.request.get("/api/session")).status()).toBe(401);
  await page.goto("/dashboard");
  await page.waitForURL(/\/login/);
});

test("denied consent returns to a usable login form", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Continue with Google", exact: true }).click();
  await page.waitForURL(/127\.0\.0\.1:3401\/authorize/);
  await page.getByRole("button", { name: "Deny test sign-in" }).click();
  await page.waitForURL(/localhost:3100\/login/);
  await expect(page.getByRole("alert")).toContainText(
    "Google sign-in was canceled. You can try again.",
  );
  const reference = new URL(page.url()).searchParams.get("reference");
  expect(reference).toMatch(/^[0-9a-f-]{36}$/);
  await expect(page.getByRole("alert")).toContainText(`Reference: ${reference}`);
  expect((await page.request.get("/api/session")).status()).toBe(401);
  await expect(
    page.getByRole("button", { name: "Continue with Google", exact: true }),
  ).toBeEnabled();
});
