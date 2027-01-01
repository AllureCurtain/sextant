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
    // Links must be absolute: retrieval clients fetch llms files out of page context.
    expect(await response.text()).not.toMatch(/\]\(\/(?!\/)/);
    const full = await request.get("/llms-full.txt");
    expect(full.status()).toBe(200);
    expect(await full.text()).not.toMatch(/\]\(\/(?!\/)/);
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

test("guide filters survive refresh and return through browser history", async ({ page }) => {
  await page.goto("/guides/");
  await page.getByRole("button", { name: "Use case", exact: true }).click();
  await expect(page).toHaveURL(/type=use-case/);
  await expect(page.locator('[data-guide-type="tutorial"]:visible')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Use case", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "All guides", exact: true }).click();
  await expect(page.locator('[data-guide-type="tutorial"]').first()).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("button", { name: "Use case", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/guides\/$/);
});

test("mobile menu and article outline work with a keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  // Exercise the available space after a downstream rename, including unbroken names.
  await page.locator(".brand-label").evaluate((label) => {
    label.firstChild!.textContent = "NorthstarInternationalStudio";
  });
  const menu = page.locator(".mobile-menu summary");
  await expect(menu).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("navigation", { name: "Mobile content navigation" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(page.locator(".mobile-menu")).not.toHaveAttribute("open");
  await page.goto("/guides/publish-useful-content/");
  await page.locator(".toc-mobile summary").click();
  await page
    .getByRole("navigation", { name: "Article sections", exact: true })
    .getByRole("link", { name: "Publish and inspect the result", exact: true })
    .click();
  await expect(page).toHaveURL(/#section-publish-and-inspect-the-result$/);
  const heading = page.locator("#section-publish-and-inspect-the-result");
  await expect(heading).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("article cover is shared consistently across visible content and social metadata", async ({
  page,
}) => {
  await page.goto("/guides/publish-useful-content/");
  await expect(page.locator(".article-cover")).toHaveAttribute("alt", /review/);
  const og = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(og).toMatch(/\/images\/guides\/publishing\.png$/);
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute("content", og!);
  await expect(page.locator('link[rel="alternate"][type="application/rss+xml"]')).toHaveAttribute(
    "href",
    /\/rss\.xml$/,
  );
});
