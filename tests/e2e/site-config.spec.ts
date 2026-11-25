import { expect, test } from "@playwright/test";
import { siteConfig } from "../../packages/site-config/src/index";
import { mailbox } from "../auth/helpers";

test("configured public identity, metadata, contacts and navigation reach both apps", async ({
  page,
  request,
}) => {
  let chatConfigRequests = 0;
  await page.route("**/api/config", (route) => {
    chatConfigRequests += 1;
    return route.fulfill({ json: { crisp: "site-config-fixture" } });
  });
  // Exercise loaders without sending data to optional third-party providers.
  await page.route("https://client.crisp.chat/**", (route) =>
    route.fulfill({ contentType: "application/javascript", body: "" }),
  );
  await page.route("https://static.cloudflareinsights.com/**", (route) =>
    route.fulfill({ contentType: "application/javascript", body: "" }),
  );
  await page.goto("/");
  await expect(page).toHaveTitle(siteConfig.brand.name);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    siteConfig.seo.saasDescription,
  );
  await expect(
    page.locator("header").getByRole("link", { name: siteConfig.brand.name, exact: true }),
  ).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Public navigation", exact: true });
  for (const link of siteConfig.navigation.public)
    await expect(nav.getByRole("link", { name: link.label, exact: true })).toHaveAttribute(
      "href",
      link.to,
    );
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(
    siteConfig.seo.saasImage ? 1 : 0,
  );
  await expect(page.getByRole("button", { name: "Join waitlist", exact: true })).toHaveCount(
    siteConfig.widgets.waitlist ? 1 : 0,
  );
  await expect(nav.locator("a")).toHaveText([
    ...siteConfig.navigation.public.map((link) => link.label),
    "Log in",
    "Get started",
  ]);
  await expect(page.locator("footer a")).toHaveText(
    siteConfig.navigation.footer.map((link) => link.label),
  );
  await expect(page.locator('link[rel="icon"]')).toHaveCount(siteConfig.seo.saasIcon ? 1 : 0);

  await page.setViewportSize({ width: 390, height: 844 });
  if (!siteConfig.widgets.themeToggle)
    await expect(page.getByRole("button", { name: /Switch to .* theme/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Open menu", exact: true }).click();
  await expect(page.locator('script[src*="client.crisp.chat"]')).toHaveCount(
    siteConfig.widgets.chat ? 1 : 0,
  );
  if (siteConfig.widgets.chat) expect(chatConfigRequests).toBeGreaterThan(0);
  else expect(chatConfigRequests).toBe(0);
  const mobile = page.getByRole("navigation", { name: "Mobile navigation", exact: true });
  for (const link of siteConfig.navigation.public)
    await expect(mobile.getByRole("link", { name: link.label, exact: true })).toHaveAttribute(
      "href",
      link.to,
    );
  await expect(mobile.locator("ul a")).toHaveText([
    ...siteConfig.navigation.public.map((link) => link.label),
    "Log in",
    "Get started",
  ]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({
    path: `${process.env.SEXTANT_TEST_RUN}/configured-saas-mobile.png`,
    fullPage: true,
  });
  await page.goto("/contact");
  const main = page.locator("main");
  const contacts = siteConfig.contact;
  const hrefs = [
    contacts.email && `mailto:${contacts.email}`,
    contacts.securityEmail && `mailto:${contacts.securityEmail}`,
    contacts.github,
    contacts.discord,
  ].filter(Boolean);
  expect(
    await main.locator("a").evaluateAll((links) => links.map((a) => a.getAttribute("href"))),
  ).toEqual(expect.arrayContaining(hrefs));
  await expect(main.locator("a")).toHaveCount(hrefs.length);
  if (hrefs.length === 0)
    await expect(main).toContainText("Contact details have not been published yet.");
  await page.goto("/login");
  await expect(page.getByRole("link", { name: siteConfig.brand.name, exact: true })).toBeVisible();

  const contentUrl = process.env.CONTENT_SITE_URL ?? "http://localhost:4322";
  await page.goto(contentUrl);
  await expect(page).toHaveTitle(`${siteConfig.brand.name} — ${siteConfig.brand.tagline}`);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    siteConfig.seo.contentDescription,
  );
  await expect(
    page.locator("header").getByRole("link", { name: siteConfig.brand.name, exact: true }),
  ).toBeVisible();
  const contentNav = page.getByRole("navigation", { name: "Content navigation", exact: true });
  for (const link of siteConfig.navigation.content)
    await expect(contentNav.getByRole("link", { name: link.label, exact: true })).toHaveAttribute(
      "href",
      link.to === "$saas" ? process.env.SAAS_SITE_URL! : link.to,
    );
  await expect(contentNav.locator("a")).toHaveText(
    siteConfig.navigation.content.map((link) => link.label),
  );
  await expect(
    page.getByRole("navigation", { name: "Content footer", exact: true }).locator("a"),
  ).toHaveText(siteConfig.navigation.contentFooter.map((link) => link.label));
  await expect(page.locator('link[rel="icon"]')).toHaveCount(siteConfig.seo.contentIcon ? 1 : 0);
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(
    siteConfig.seo.contentImage ? 1 : 0,
  );
  await expect(page.getByRole("textbox", { name: "Newsletter email", exact: true })).toHaveCount(
    siteConfig.widgets.newsletter ? 1 : 0,
  );
  if (!siteConfig.widgets.newsletter)
    await expect(page.locator("script").filter({ hasText: "newsletter-form" })).toHaveCount(0);
  await expect(page.locator('script[src*="cloudflareinsights"]')).toHaveCount(
    siteConfig.widgets.contentAnalytics && process.env.PUBLIC_CF_ANALYTICS_TOKEN ? 1 : 0,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({
    path: `${process.env.SEXTANT_TEST_RUN}/configured-content-mobile.png`,
    fullPage: true,
  });
  const llms = await request.get(`${contentUrl}/llms.txt`);
  expect(await llms.text()).toContain(`# ${siteConfig.brand.name}`);
});

test("configured app navigation retains account isolation and admin authorization", async ({
  page,
}) => {
  await page.context().setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
  await page.goto("/signup");
  const email = `config-${crypto.randomUUID()}@example.test`;
  await page.getByLabel("Name", { exact: true }).fill("Configuration reviewer");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("Configuration-review-4382!");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
  const welcome = await mailbox(email, `Welcome to ${siteConfig.brand.name}`);
  expect(welcome.text).toContain(`The ${siteConfig.brand.name} team`);
  await page.setViewportSize({ width: 390, height: 844 });
  const nav = page.getByRole("navigation", { name: "App navigation", exact: true });
  for (const item of siteConfig.navigation.app.filter((item) => item.key !== "admin"))
    await expect(nav.getByRole("link", { name: item.label, exact: true })).toHaveAttribute(
      "href",
      `/${item.key}`,
    );
  await expect(nav.locator("a")).toHaveText(
    siteConfig.navigation.app.filter((item) => item.key !== "admin").map((item) => item.label),
  );
  await expect(nav.locator('a[href="/admin"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Notifications/ })).toHaveCount(
    siteConfig.widgets.notifications ? 1 : 0,
  );
  const denied = await page.request.get("/api/admin/users");
  expect(denied.status()).toBe(403);
});
