import { expect, test } from "@playwright/test";

test.describe("saas app", () => {
  test("landing page returns 200 and renders", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("body")).toBeVisible();
  });

  test("pricing page returns 200", async ({ page }) => {
    const response = await page.goto("/pricing");
    expect(response?.status()).toBe(200);
  });

  test("login page returns 200", async ({ page }) => {
    const response = await page.goto("/login");
    expect(response?.status()).toBe(200);
  });

  test("sign-up page returns 200", async ({ page }) => {
    const response = await page.goto("/signup");
    expect(response?.status()).toBe(200);
  });
});

test("blog URL pagination survives refresh and article navigation", async ({ page }) => {
  await page.goto("/blog?page=2");
  await expect(page.getByRole("navigation", { name: "Blog pages" })).toContainText("Page 2 of 2");
  await expect(page.locator("main ul > li")).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole("navigation", { name: "Blog pages" })).toContainText("Page 2 of 2");
  await page.getByRole("link", { name: "Previous posts" }).click();
  await expect(page.locator("main ul > li")).toHaveCount(2);
  await page.locator("main ul > li a").first().click();
  await expect(page.locator("article h1")).toBeVisible();
  await page.getByRole("link", { name: "All posts", exact: false }).click();
  await page.getByRole("link", { name: "Next posts" }).click();
  await expect(page).toHaveURL(/page=2/);
  await page.goto("/blog?page=999");
  await expect(page.getByRole("navigation", { name: "Blog pages" })).toContainText("Page 2 of 2");
  await page.goto("/blog?page=invalid");
  await expect(page.getByRole("navigation", { name: "Blog pages" })).toContainText("Page 1 of 2");
  expect((await page.goto("/blog/missing-acceptance-post"))?.status()).toBe(404);
});
