import { siteConfig } from "../../packages/site-config/src/index";
import { expect, test } from "@playwright/test";

test.describe("content site", () => {
  test("home page returns 200 and renders", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("body")).toBeVisible();
  });

  test("a generated keyword page returns 200", async ({ page }) => {
    const response = await page.goto("/keywords/cloudflare-workers/");
    expect(response?.status()).toBe(200);
  });

  test("content navigation preserves queries and fragments at the canonical URL", async ({
    page,
  }) => {
    // Astro dev serves the canonical form; test:content:urls verifies old URLs on workerd.
    await page.goto(
      "/keywords/cloudflare-workers/questions/?source=link#what-is-cloudflare-workers",
    );
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === "/keywords/cloudflare-workers/questions/" &&
        url.search === "?source=link" &&
        url.hash === "#what-is-cloudflare-workers",
    );
    await expect(page.locator("#what-is-cloudflare-workers")).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `${process.env.PUBLIC_SITE_URL ?? "http://localhost:4321"}/keywords/cloudflare-workers/questions/`,
    );
  });

  test("sitemap.xml is served", async ({ request }) => {
    const response = await request.get("/sitemap.xml");
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain("<urlset");
  });

  test("llms.txt is served", async ({ request }) => {
    const response = await request.get("/llms.txt");
    expect(response.status()).toBe(200);
  });
});

test("newsletter saves the preference across the independent app origins without claiming delivery", async ({
  page,
}) => {
  test.skip(!siteConfig.widgets.newsletter, "Newsletter presentation is disabled by site config");
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Newsletter email", exact: true })
    .fill(`content-newsletter-${crypto.randomUUID()}@example.test`);
  await page.getByRole("button", { name: "Subscribe", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Your subscription preference is saved.");
});
