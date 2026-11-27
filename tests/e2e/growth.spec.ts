import { expect, test } from "@playwright/test";
test.skip(process.env.SEXTANT_ANALYTICS_TEST !== "posthog", "Dedicated PostHog fixture only");
for (const surface of ["content", "product"] as const) {
  test(`${surface}: explicit opt-in, private query removal and revocation`, async ({ page }) => {
    const captured: Record<string, unknown>[] = [];
    await page.route("https://analytics.example.test/**", async (route) => {
      captured.push(route.request().postDataJSON());
      await route.fulfill({ json: { status: 1 } });
    });
    const origin =
      surface === "content" ? process.env.CONTENT_SITE_URL! : process.env.SAAS_SITE_URL!;
    await page.goto(origin + "/?token=private@example.test#secret");
    const preferences = page.getByRole("complementary", { name: "Analytics preferences" });
    await expect(preferences).toBeVisible();
    expect(captured).toHaveLength(0);
    await preferences.getByRole("button", { name: "Allow analytics" }).click();
    await expect.poll(() => captured.length).toBe(1);
    expect(JSON.stringify(captured)).not.toMatch(/private@example|token=|#secret|replay|userAgent/);
    await expect(page.locator('script[data-sextant-analytics="posthog"]')).toHaveCount(0);
    await preferences.getByRole("button", { name: "Change preference" }).click();
    await preferences.getByRole("button", { name: "Keep analytics off" }).click();
    await expect(preferences).toContainText("Product analytics off");
    await page.reload();
    await expect(preferences).toContainText("Product analytics off");
    expect(captured).toHaveLength(1);
  });
}
test("account changes reset identity and cross-tab revocation stops collection", async ({
  page,
  context,
}) => {
  const captured: Array<{ distinct_id: string; event: string }> = [];
  await context.route("https://analytics.example.test/**", async (route) => {
    captured.push(route.request().postDataJSON());
    await route.fulfill({ json: { status: 1 } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect.poll(() => captured.length).toBe(1);
  const anonymous = captured[0].distinct_id;
  const signup = await context.request.post("/api/auth/sign-up/email", {
    headers: { Origin: process.env.SAAS_SITE_URL! },
    data: {
      name: "Growth test",
      email: `growth-${crypto.randomUUID()}@example.test`,
      password: "Growth-test-password-123!",
    },
  });
  expect(signup.ok()).toBe(true);
  const user = (await signup.json()).user;
  await page.reload();
  await expect.poll(() => captured.some((e) => e.distinct_id === `user:${user.id}`)).toBe(true);
  const second = await context.newPage();
  await second.goto("/");
  await page.getByRole("button", { name: "Change preference" }).click();
  await page.getByRole("button", { name: "Keep analytics off" }).click();
  await expect(second.getByRole("complementary", { name: "Analytics preferences" })).toContainText(
    "Product analytics off",
  );
  const signedOut = await context.request.post("/api/auth/sign-out", {
    headers: { Origin: process.env.SAAS_SITE_URL! },
    data: {},
  });
  expect(signedOut.ok()).toBe(true);
  await page.reload();
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect
    .poll(
      () =>
        captured.at(-1)?.distinct_id !== `user:${user.id}` &&
        captured.at(-1)?.distinct_id !== anonymous,
    )
    .toBe(true);
});

test("blocked capture leaves navigation usable", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("https://analytics.example.test/**", (route) => route.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await page.getByRole("link", { name: "Blog", exact: true }).first().click();
  await expect(page).toHaveURL((url) => url.pathname === "/blog");
  expect(errors).toEqual([]);
});
