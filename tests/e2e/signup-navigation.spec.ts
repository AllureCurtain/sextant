import { waitForSignupForm } from "./helpers/signup-navigation";
import { expect, test } from "@playwright/test";

test("signup remains reachable during delayed startup and session resolution", async ({
  page,
  context,
}) => {
  await context.setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
  await page.route("https://fonts.googleapis.com/**", (route) => route.abort());
  const observations: Array<{ path: string; status: number }> = [];
  page.on("response", (r) => {
    const path = new URL(r.url()).pathname;
    if (r.status() >= 400 || path === "/src/routes/signup.tsx" || r.request().isNavigationRequest())
      observations.push({ path, status: r.status() });
  });
  await page.route("**/api/auth/get-session**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    await route.continue();
  });
  await page.route("**/src/routes/signup.tsx*", async (route) => {
    if (new URL(route.request().url()).searchParams.has("tsr-split"))
      await new Promise((resolve) => setTimeout(resolve, 6500));
    await route.continue();
  });
  {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/auth/get-session",
    );
    await page.locator('a[href="/signup"]').first().click();
    try {
      await waitForSignupForm(page);
      expect(new URL(page.url()).pathname).toBe("/signup");
      await page.getByLabel("Name", { exact: true }).fill("Delayed route acceptance");
      await page
        .getByLabel("Email", { exact: true })
        .fill(`delayed-${crypto.randomUUID()}@example.test`);
      await page.getByLabel("Password", { exact: true }).fill("Delayed-route-password-123!");
      await page.getByRole("button", { name: "Create account", exact: true }).click();
      await expect(page).toHaveURL(/\/dashboard/);
      await expect(page.getByTestId("credit-balance")).toHaveText("10");
    } catch (error) {
      console.log(
        JSON.stringify({
          event: "signup_navigation_probe",
          path: new URL(page.url()).pathname,
          observations,
        }),
      );
      throw error;
    }
  }
});
