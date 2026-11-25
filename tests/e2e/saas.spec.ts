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
  const site = (await import("../../packages/site-config/src/index")).siteConfig;
  test.skip(site.blog?.enabled === false, "Blog is disabled");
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

test("SaaS public metadata, indexing policy and disabled blog share one configuration", async ({
  page,
  request,
}) => {
  const site = (await import("../../packages/site-config/src/index")).siteConfig;
  const origin = process.env.SAAS_SITE_URL!;
  const productionFixture = process.env.SEXTANT_SEO_PUBLIC === "true";
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain(
    productionFixture ? `Sitemap: ${origin}/sitemap.xml` : "Disallow: /",
  );
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  const xml = await sitemap.text();
  expect(xml).not.toMatch(/<loc>[^<]*(?:dashboard|settings|admin|api\/|login|signup)/);
  if (!productionFixture) expect(xml).not.toContain("<loc>");
  await page.goto("/");
  await page.locator('a[href="/pricing"]').first().click();
  await expect(page).toHaveTitle(`Pricing — ${site.brand.name}`);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${origin}/pricing`);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    productionFixture ? "index, follow" : "noindex, nofollow",
  );
  if (site.blog?.enabled === false) {
    expect(xml).not.toContain(`${origin}/blog`);
    await expect(page.locator('header a[href="/blog"]')).toHaveCount(0);
    expect((await request.get("/blog")).status()).toBe(404);
    expect((await request.get("/blog/introducing-sextant")).status()).toBe(404);
  } else {
    if (productionFixture) expect(xml).toContain(`${origin}/blog/introducing-sextant`);
    await page.getByRole("link", { name: "Blog", exact: true }).first().click();
    if (!(await page.locator('main a[href="/blog/introducing-sextant"]').count()))
      await page.getByRole("link", { name: "Next posts" }).click();
    await page.locator('main a[href="/blog/introducing-sextant"]').click();
    await expect(page).toHaveTitle(
      `Introducing Sextant: a Cloudflare-native SaaS starter — ${site.brand.name}`,
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `${origin}/blog/introducing-sextant`,
    );
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "article");
    await page.reload();
    await expect(page).toHaveTitle(
      `Introducing Sextant: a Cloudflare-native SaaS starter — ${site.brand.name}`,
    );
  }
});
