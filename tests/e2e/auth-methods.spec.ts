import { expect, test } from "@playwright/test";
const mode = process.env.SEXTANT_AUTH_METHODS_TEST;
test.skip(!mode, "Explicit server authentication-method fixture");
test("server configuration rejects disabled direct methods and keeps OAuth-only forms usable", async ({
  page,
  request,
}) => {
  await page.context().setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
  const origin = process.env.SAAS_SITE_URL!;
  const headers = { Origin: origin, "CF-Connecting-IP": crypto.randomUUID() };
  const config = await (await request.get(`${origin}/api/config`)).json();
  expect(config.credentialLogin).toBe(false);
  expect(config.githubOAuth).toBe(false);
  expect(config.googleOAuth).toBe(mode === "oauth");
  for (const endpoint of ["sign-up/email", "sign-in/email"]) {
    const response = await request.post(`${origin}/api/auth/${endpoint}`, {
      headers,
      data: {
        name: "Disabled fixture",
        email: `disabled-${crypto.randomUUID()}@example.test`,
        password: "Disabled-password-7381!",
      },
    });
    expect(response.status()).toBeGreaterThanOrEqual(400);
    expect(response.status()).toBeLessThan(500);
  }
  for (const provider of mode === "none" ? ["google", "github"] : ["github"]) {
    const response = await request.post(`${origin}/api/auth/sign-in/social`, {
      headers,
      data: { provider, callbackURL: "/dashboard" },
    });
    expect(response.status()).toBe(403);
    const callback = await request.get(
      `${origin}/api/auth/callback/${provider}?code=fixture&state=fixture`,
      { headers, maxRedirects: 0 },
    );
    expect(callback.status()).toBeGreaterThanOrEqual(300);
    expect(callback.status()).toBeLessThan(500);
  }
  for (const path of ["/login", "/signup"]) {
    await page.goto(path);
    await expect(
      page.getByRole("button", { name: "Continue with GitHub", exact: true }),
    ).toBeDisabled();
    await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
    if (mode === "none")
      await expect(
        page.getByText(
          "Sign-in is unavailable. Contact the site owner to configure a login method.",
        ),
      ).toBeVisible();
    else
      await expect(
        page.getByRole("button", { name: "Continue with Google", exact: true }),
      ).toBeEnabled();
  }
  if (mode === "oauth") {
    await page.getByRole("button", { name: "Continue with Google", exact: true }).click();
    await page.waitForURL(/127\.0\.0\.1:3401\/authorize/);
    await page.getByRole("button", { name: "Allow test sign-in" }).click();
    await page.waitForURL(/localhost:3100\/dashboard/);
    await expect(page.getByTestId("credit-balance")).toHaveText("10");
    await page.getByRole("button", { name: "Account menu", exact: true }).click();
    await page.getByRole("menuitem", { name: "Log out", exact: true }).click();
    await page.waitForURL(origin + "/");
    expect((await page.request.get("/api/session")).status()).toBe(401);
  }
});
