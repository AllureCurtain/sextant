import { expect, test } from "@playwright/test";
import { link, mailbox, password, replacement } from "./helpers";

test("signup verification and password recovery work through the rendered forms", async ({
  page,
}) => {
  const email = `browser-auth-${crypto.randomUUID()}@example.test`;
  await page.goto("/signup");
  await page.getByLabel("Name", { exact: true }).fill("Browser Auth");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByText(/Check your email/i).first()).toBeVisible();
  await page.route("**/api/auth/send-verification-email", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ message: "Unavailable" }),
    }),
  );
  await page.getByRole("button", { name: "Resend verification email", exact: true }).click();
  await expect(
    page.getByText("Could not request a verification link. Please try again."),
  ).toBeVisible();
  await page.unroute("**/api/auth/send-verification-email");
  const resent = page.waitForResponse((response) =>
    response.url().endsWith("/api/auth/send-verification-email"),
  );
  await page.getByRole("button", { name: "Resend verification email", exact: true }).click();
  const resendStatus = (await resent).status();
  expect(resendStatus).toBe(200);
  await expect(page.getByRole("button", { name: /Resend in/ })).toBeDisabled();
  await page.goto(link(await mailbox(email, "Verify your email address", resendStatus)));
  // Verification does not create a session; the protected dashboard redirects to login.
  await page.waitForURL(/\/login/);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
  await page.getByRole("button", { name: "Account menu", exact: true }).click();
  await page.getByRole("menuitem", { name: "Log out", exact: true }).click();
  await page.goto("/forgot-password");
  await page.getByLabel("Email", { exact: true }).fill(email);
  const [reset] = await Promise.all([
    page.waitForResponse("**/api/auth/request-password-reset"),
    page.getByRole("button", { name: "Send reset link", exact: true }).click(),
  ]);
  expect(reset.status()).toBe(200);
  await expect(page.getByText(/If an account exists/)).toBeVisible();
  await page.goto(link(await mailbox(email, "Reset your password", reset.status())));
  await page.getByLabel("New password", { exact: true }).fill(replacement);
  await page.getByLabel("Confirm password", { exact: true }).fill("Different-password-12!");
  await page.getByRole("button", { name: "Set password", exact: true }).click();
  await expect(page.getByText("Passwords do not match")).toBeVisible();
  await page.getByLabel("Confirm password", { exact: true }).fill(replacement);
  await page.getByRole("button", { name: "Set password", exact: true }).click();
  await page.waitForURL(/\/login/);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(replacement);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
});

test("password forms use POST and cannot submit before hydration", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const path of ["/forgot-password", "/reset-password?token=fixture"]) {
    await page.goto(path);
    await expect(page.locator("form")).toHaveAttribute("method", "post");
    await expect(page.locator('button[type="submit"]')).toBeDisabled();
  }
  await context.close();
});
