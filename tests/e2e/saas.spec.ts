import { expect, test } from "@playwright/test";

test("template adoption and product signup have distinct public entry points", async ({
  page,
  request,
}) => {
  const { siteConfig, capabilities } = await import("../../packages/site-config/src/index");
  const template = siteConfig.homepage !== "product" && Object.values(capabilities).every(Boolean);
  const response = await request.get("/");
  expect(response.status()).toBe(200);
  const html = await response.text();
  await page.goto("/");
  if (template) {
    // Inspect initial HTML as well as hydrated navigation: a crawler need not execute scripts.
    expect(html).toContain("MIT-licensed Cloudflare SaaS template");
    expect(html).toContain("Astro content site");
    expect(html).toContain("D1 or PostgreSQL");
    expect(html).not.toContain("Sample testimonial");
    const create = page
      .locator("main")
      .getByRole("link", { name: "Create your project", exact: true })
      .first();
    await expect(create).toHaveAttribute("href", "/docs");
    if (siteConfig.contact.github)
      await expect(page.getByRole("link", { name: "View source on GitHub" })).toHaveAttribute(
        "href",
        siteConfig.contact.github,
      );
    await expect(
      page.locator("main").getByRole("link", { name: "Try the demo", exact: true }).first(),
    ).toHaveAttribute("href", "/signup");
    await create.click();
    await expect(page).toHaveURL(/\/docs\/?$/);
    await expect(page.getByRole("heading", { name: "Quickstart", exact: true })).toBeVisible();
  } else {
    await expect(
      page.locator("main").getByRole("link", { name: "Get started", exact: true }),
    ).toHaveAttribute("href", "/signup");
    await expect(page.getByRole("link", { name: "View source on GitHub" })).toHaveCount(0);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu", exact: true }).click();
  const menu = page.getByRole("navigation", { name: "Mobile navigation" });
  await expect(
    menu.getByRole("link", { name: template ? "Create a project" : "Get started", exact: true }),
  ).toHaveAttribute("href", template ? "/docs" : "/signup");
  if (capabilities.billing) {
    await page.goto("/pricing");
    if (template) {
      await expect(
        page.getByRole("heading", { name: "Demo plans and credits", exact: true }),
      ).toBeVisible();
      await expect(page.locator("main")).toContainText("not a price for the open-source template");
    } else {
      await expect(
        page.getByRole("heading", { name: "Simple, honest pricing", exact: true }),
      ).toBeVisible();
      await expect(page.locator("main")).not.toContainText(
        "not a price for the open-source template",
      );
    }
  }
});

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

test("blog URL pagination survives refresh and article navigation", async ({ page, request }) => {
  const site = (await import("../../packages/site-config/src/index")).siteConfig;
  test.skip(site.blog?.enabled === false, "Blog is disabled");
  const origin = process.env.SAAS_SITE_URL!;
  const firstPage = await request.get("/blog", { maxRedirects: 0 });
  expect(firstPage.status()).toBe(200);
  expect(firstPage.headers().location).toBeUndefined();
  expect(await firstPage.text()).toContain(`rel="canonical" href="${origin}/blog"`);
  const secondPage = await request.get("/blog?page=2", { maxRedirects: 0 });
  expect(secondPage.status()).toBe(200);
  expect(await secondPage.text()).toContain(`rel="canonical" href="${origin}/blog?page=2"`);
  await page.goto("/blog?page=2");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `${origin}/blog?page=2`,
  );
  await expect(page.getByRole("navigation", { name: "Blog pages" })).toContainText("Page 2 of 2");
  await expect(page.locator("main ul > li")).toHaveCount(1);
  await page.reload();
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    "content",
    `${origin}/blog?page=2`,
  );
  await expect(page.getByRole("navigation", { name: "Blog pages" })).toContainText("Page 2 of 2");
  await page.getByRole("link", { name: "Previous posts" }).click();
  await expect(page).toHaveURL(`${origin}/blog`);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${origin}/blog`);
  await expect(page.locator("main ul > li")).toHaveCount(2);
  await page.locator("main ul > li a").first().click();
  await expect(page.locator("article h1")).toBeVisible();
  await page.getByRole("link", { name: "All posts", exact: false }).click();
  await page.getByRole("link", { name: "Next posts" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `${origin}/blog?page=2`,
  );
  await page.goto("/blog?page=999");
  await expect(page.getByRole("navigation", { name: "Blog pages" })).toContainText("Page 2 of 2");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `${origin}/blog?page=2`,
  );
  await page.goto("/blog?page=invalid");
  await expect(page.getByRole("navigation", { name: "Blog pages" })).toContainText("Page 1 of 2");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${origin}/blog`);
  await page.goto("/blog?page=2&utm_source=acceptance");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `${origin}/blog?page=2`,
  );
  expect((await page.goto("/blog/missing-acceptance-post"))?.status()).toBe(404);
});

test("SaaS public metadata, indexing policy and disabled blog share one configuration", async ({
  page,
  request,
}) => {
  const { siteConfig: site, capabilities } = await import("../../packages/site-config/src/index");
  const template = site.homepage !== "product" && Object.values(capabilities).every(Boolean);
  const origin = process.env.SAAS_SITE_URL!;
  const productionFixture = process.env.SEXTANT_SEO_PUBLIC === "true";
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain(
    productionFixture ? `Sitemap: ${origin}/sitemap.xml` : "Disallow: /",
  );
  const robotsBody = await robots.text();
  expect(robotsBody.includes("User-agent: ChatGPT-User")).toBe(
    productionFixture && site.seo.allowAiRetrieval === true,
  );
  if (productionFixture && site.seo.allowAiRetrieval) {
    const retrievalRules = robotsBody.split("User-agent: Perplexity-User")[1];
    expect(retrievalRules).toContain("Allow: /");
    for (const path of ["/api/", "/dashboard", "/settings", "/admin", "/login", "/signup"])
      expect(retrievalRules).toContain(`Disallow: ${path}`);
  }
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  expect(sitemap.headers()["x-robots-tag"]).toBe(productionFixture ? undefined : "noindex");
  const xml = await sitemap.text();
  expect(xml).not.toMatch(/<loc>[^<]*(?:dashboard|settings|admin|api\/|login|signup)/);
  if (!productionFixture) expect(xml).not.toContain("<loc>");
  const llms = await request.get("/llms.txt");
  expect(llms.status()).toBe(200);
  expect(llms.headers()["content-type"]).toContain("text/plain");
  expect(llms.headers()["x-robots-tag"]).toBe(productionFixture ? undefined : "noindex");
  const llmsText = await llms.text();
  expect(llmsText).not.toMatch(/\/(?:dashboard|settings|admin|api\/|login|signup)/);
  const llmsFull = await request.get("/llms-full.txt");
  expect(llmsFull.status()).toBe(200);
  const llmsFullText = await llmsFull.text();
  expect(llmsFullText).not.toMatch(/\]\(\/(?!\/)/);
  expect(llmsFull.headers()["x-robots-tag"]).toBe(productionFixture ? undefined : "noindex");
  if (productionFixture) {
    expect(llmsText).toContain(`](${origin}/`);
    expect(llmsText).toContain(`](${origin}/pricing)`);
    expect(llmsFullText).toContain("## ");
    if (site.blog?.enabled !== false) {
      expect(llmsFullText).toContain(`](${origin}/docs)`);
      expect(llmsFullText).toContain(`](${origin}/docs/deployment)`);
    }
    if (site.blog?.enabled !== false) expect(llmsText).toContain(`](${origin}/blog/`);
  } else {
    expect(llmsText).not.toContain("](http");
    expect(llmsFullText).not.toContain("## ");
  }
  await page.goto("/");
  const homepageTitle = `${site.brand.name} — ${site.brand.tagline}`;
  await expect(page).toHaveTitle(homepageTitle);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", homepageTitle);
  await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
    "content",
    homepageTitle,
  );
  await page.locator('a[href="/pricing"]').first().click();
  await expect(page).toHaveTitle(
    `${template ? "Demo pricing and credits" : "Pricing"} — ${site.brand.name}`,
  );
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
    await expect(page).toHaveURL(/\/blog$/);
    await expect(page.locator("main ul > li").first()).toBeVisible();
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
