import { contentPath } from "../../apps/content/src/lib/paths";
import { expect, test } from "@playwright/test";
import { capabilities, publicContactLinks, siteConfig } from "../../packages/site-config/src/index";
import { browserAnalyticsConfig } from "../../packages/analytics/src/index";
import { mailbox } from "../auth/helpers";

const template = siteConfig.homepage !== "product" && Object.values(capabilities).every(Boolean);
const loginLabel = template ? "Demo log in" : "Log in";
const publicLinkLabel = (link: { to: string; label: string }) =>
  template && link.to === "/pricing" ? "Demo pricing" : link.label;

test("configured public identity, metadata, contacts and navigation reach both apps", async ({
  page,
  request,
}) => {
  const chatEnabled = siteConfig.widgets.chat && process.env.VITE_CHAT_IN_DEVELOPMENT === "true";
  let chatConfigRequests = 0;
  await page.route("**/api/config", (route) => {
    chatConfigRequests += 1;
    return route.fulfill({ json: { crisp: "00000000-0000-4000-8000-000000000001" } });
  });
  // Exercise loaders without sending data to optional third-party providers.
  await page.route("https://client.crisp.chat/**", (route) =>
    route.fulfill({ contentType: "application/javascript", body: "" }),
  );
  await page.route("https://static.cloudflareinsights.com/**", (route) =>
    route.fulfill({ contentType: "application/javascript", body: "" }),
  );
  await page.goto("/");
  await expect(page).toHaveTitle(`${siteConfig.brand.name} — ${siteConfig.brand.tagline}`);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    siteConfig.seo.saasDescription,
  );
  await expect(
    page.locator("header").getByRole("link", { name: siteConfig.brand.name, exact: true }),
  ).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Public navigation", exact: true });
  for (const link of siteConfig.navigation.public)
    await expect(
      nav.getByRole("link", { name: publicLinkLabel(link), exact: true }),
    ).toHaveAttribute("href", link.to);
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(
    siteConfig.seo.saasImage ? 1 : 0,
  );
  await expect(page.getByRole("button", { name: "Join waitlist", exact: true })).toHaveCount(
    siteConfig.widgets.waitlist ? 1 : 0,
  );
  const guideLink = page.getByRole("link", { name: "Cloudflare SaaS starter guides", exact: true });
  await expect(guideLink).toHaveCount(siteConfig.content?.origin ? 1 : 0);
  if (siteConfig.content?.origin)
    await expect(guideLink).toHaveAttribute(
      "href",
      `${siteConfig.content.origin}/guides/choose-sextant/`,
    );
  await expect(nav.locator("a")).toHaveText([
    ...siteConfig.navigation.public.map(publicLinkLabel),
    loginLabel,
    template ? "Create a project" : "Get started",
  ]);
  await expect(
    page.getByRole("navigation", { name: "Footer navigation", exact: true }).locator("a"),
  ).toHaveText(siteConfig.navigation.footer.map((link) => link.label));
  await expect(page.locator('link[rel="icon"]')).toHaveCount(siteConfig.seo.saasIcon ? 1 : 0);
  const socialLinks = publicContactLinks(siteConfig);
  const social = page.getByRole("navigation", { name: "Social links", exact: true });
  await expect(social).toHaveCount(socialLinks.length ? 1 : 0);
  for (const link of socialLinks)
    await expect(social.getByRole("link", { name: link.label, exact: true })).toHaveAttribute(
      "href",
      link.url,
    );

  await page.setViewportSize({ width: 390, height: 844 });
  if (!siteConfig.widgets.themeToggle)
    await expect(page.getByRole("button", { name: /Switch to .* theme/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Open menu", exact: true }).click();
  await expect(page.locator('script[src*="client.crisp.chat"]')).toHaveCount(chatEnabled ? 1 : 0);
  if (chatEnabled) expect(chatConfigRequests).toBeGreaterThan(0);
  else expect(chatConfigRequests).toBe(0);
  const mobile = page.getByRole("navigation", { name: "Mobile navigation", exact: true });
  for (const link of siteConfig.navigation.public)
    await expect(
      mobile.getByRole("link", { name: publicLinkLabel(link), exact: true }),
    ).toHaveAttribute("href", link.to);
  await expect(mobile.locator("ul a")).toHaveText([
    ...siteConfig.navigation.public.map(publicLinkLabel),
    loginLabel,
    template ? "Create a project" : "Get started",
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
    contacts.securityEmail && `mailto:${contacts.securityEmail}`,
    ...publicContactLinks(siteConfig).map((link) => link.url),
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
  await expect(page).toHaveTitle(
    siteConfig.content?.metaTitle ?? siteConfig.content?.title ?? `${siteConfig.brand.name} guides`,
  );
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    siteConfig.seo.contentDescription,
  );
  await expect(
    page
      .locator("header")
      .getByRole("link", { name: `${siteConfig.brand.name} guidebook home`, exact: true }),
  ).toBeVisible();
  await page.locator(".mobile-menu summary").click();
  const contentNav = page.getByRole("navigation", {
    name: "Mobile content navigation",
    exact: true,
  });
  await expect(contentNav).toBeVisible();
  const contentSocial = page.getByRole("navigation", { name: "Social links", exact: true });
  await expect(contentSocial).toHaveCount(socialLinks.length ? 1 : 0);
  for (const link of socialLinks)
    await expect(
      contentSocial.getByRole("link", { name: link.label, exact: true }),
    ).toHaveAttribute("href", link.url);
  for (const link of siteConfig.navigation.content)
    await expect(contentNav.getByRole("link", { name: link.label, exact: true })).toHaveAttribute(
      "href",
      link.to === "$saas" ? process.env.SAAS_SITE_URL! : contentPath(link.to),
    );
  expect(
    (await contentNav.locator("a").allTextContents()).map((text) => text.replace(/↗$/, "").trim()),
  ).toEqual(siteConfig.navigation.content.map((link) => link.label));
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
  const analytics = browserAnalyticsConfig(process.env, "PUBLIC", {
    production: false,
    enabled: siteConfig.widgets.contentAnalytics,
  });
  await expect(page.locator("script[data-sextant-analytics]")).toHaveCount(
    analytics.provider === "none" ? 0 : 1,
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

test("public account links wait for the session response", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requested!: () => void;
  const observed = new Promise<void>((resolve) => {
    requested = resolve;
  });
  await page.route("**/api/auth/get-session**", async (route) => {
    requested();
    await gate;
    await route.continue();
  });
  try {
    await page.goto("/pricing", { waitUntil: "domcontentloaded" });
    await observed;
    const nav = page.getByRole("navigation", { name: "Public navigation", exact: true });
    await expect(nav.getByRole("link", { name: loginLabel, exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Account menu", exact: true })).toHaveCount(0);
    release();
    await expect(nav.getByRole("link", { name: loginLabel, exact: true })).toBeVisible();
  } finally {
    release();
  }
});

test("account menu follows configuration with keyboard, profile/billing destinations and retryable logout", async ({
  page,
}) => {
  await page.context().setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
  await page.goto("/signup");
  const email = `menu-${crypto.randomUUID()}@example.test`;
  await page.getByLabel("Name", { exact: true }).fill("Menu reviewer");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("Menu-review-4382!");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
  const trigger = page.getByRole("button", { name: "Account menu", exact: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu", { name: "Account menu", exact: true });
  await expect(menu.getByRole("menuitem")).toHaveText([
    ...siteConfig.navigation.account.map((item) => item.label),
    "Log out",
  ]);
  await expect(menu).toContainText(email);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();

  const profile = siteConfig.navigation.account.find((item) => item.key === "profile");
  if (profile) {
    await page.goto("/settings?tab=files");
    await expect(page.getByRole("tab", { name: "Files", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await trigger.click();
    await menu.getByRole("menuitem", { name: profile.label, exact: true }).click();
    await expect(page.getByRole("tab", { name: "Profile", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await page.reload();
    await expect(page.getByRole("tab", { name: "Profile", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  }

  await page.goto("/pricing");
  const publicNav = page.getByRole("navigation", { name: "Public navigation", exact: true });
  await expect(publicNav.getByRole("link", { name: loginLabel, exact: true })).toHaveCount(0);
  await expect(trigger).toBeVisible();
  const billing = siteConfig.navigation.account.find((item) => item.key === "billing");
  if (billing) {
    await trigger.click();
    await menu.getByRole("menuitem", { name: billing.label, exact: true }).click();
    await page.waitForURL(/\/dashboard.*#billing/);
    await expect(page.locator("#billing")).toBeInViewport();
  } else await page.goto("/dashboard");

  await page.evaluate(() => document.documentElement.classList.add("dark"));
  const contrasts = await page.locator("aside a, aside p").evaluateAll((nodes) => {
    const luminance = (channels: number[]) =>
      channels
        .map((x) => x / 255)
        .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
        .reduce((sum, x, i) => sum + x * [0.2126, 0.7152, 0.0722][i], 0);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d")!;
    return nodes.map((node) => {
      const background = getComputedStyle(node.closest("aside")!).backgroundColor;
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, 1, 1);
      const bg = luminance([...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3));
      ctx.fillStyle = getComputedStyle(node).color;
      ctx.fillRect(0, 0, 1, 1);
      const fg = luminance([...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3));
      return (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
    });
  });
  expect(contrasts.length).toBeGreaterThan(0);
  for (const contrast of contrasts) expect(contrast).toBeGreaterThanOrEqual(4.5);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: `${process.env.SEXTANT_TEST_RUN}/account-dark-desktop.png`,
    animations: "disabled",
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await trigger.click();
  const bounds = await menu.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: `${process.env.SEXTANT_TEST_RUN}/account-mobile.png`,
    animations: "disabled",
  });
  let attempts = 0;
  await page.route("**/api/auth/sign-out", (route) =>
    ++attempts === 1
      ? route.fulfill({ status: 503, json: { message: "Temporary fixture failure" } })
      : route.continue(),
  );
  await menu.getByRole("menuitem", { name: "Log out", exact: true }).click();
  await expect(menu.getByRole("alert")).toHaveText("Could not log out. Please try again.");
  await menu.getByRole("menuitem", { name: "Log out", exact: true }).click();
  await page.waitForURL(/\/$/);
  await expect(trigger).toHaveCount(0);
  expect((await page.request.get("/api/session")).status()).toBe(401);
});

test("theme applies before hydration, persists a choice and tolerates blocked storage", async ({
  page,
}) => {
  test.skip(
    !siteConfig.widgets.themeToggle ||
      (siteConfig.appearance?.defaultTheme ?? "system") !== "system",
  );
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: "Switch to light theme", exact: true }).first().click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("Storage blocked");
      },
    });
  });
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: "Switch to light theme", exact: true }).first().click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("configured local logos follow light, dark and fixed sidebar surfaces", async ({ page }) => {
  test.skip(
    !siteConfig.brand.logoLight || !siteConfig.brand.logoDark,
    "Alternate local logo fixture",
  );
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const brand = page
    .locator("header")
    .getByRole("link", { name: siteConfig.brand.name, exact: true });
  await expect(brand.locator(`img[src="${siteConfig.brand.logoLight}"]`)).toBeVisible();
  expect(
    await brand
      .locator(`img[src="${siteConfig.brand.logoLight}"]`)
      .evaluate((image) => (image as HTMLImageElement).naturalWidth),
  ).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Switch to dark theme", exact: true }).first().click();
  await expect(brand.locator(`img[src="${siteConfig.brand.logoDark}"]`)).toBeVisible();
  await page.screenshot({ path: `${process.env.SEXTANT_TEST_RUN}/configured-logo-dark.png` });
  const origin = process.env.SAAS_SITE_URL!;
  const signup = await page.request.post(`${origin}/api/auth/sign-up/email`, {
    headers: { Origin: origin, "CF-Connecting-IP": crypto.randomUUID() },
    data: {
      name: "Brand fixture",
      email: `brand-${crypto.randomUUID()}@example.test`,
      password: "Brand-fixture-7381!",
    },
  });
  expect(signup.ok()).toBe(true);
  await page.goto("/dashboard");
  await expect(page.locator(`aside img[src="${siteConfig.brand.logoDark}"]`)).toBeVisible();
  await page.goto(process.env.CONTENT_SITE_URL!);
  await expect(
    page.locator("header").locator(`img[src="${siteConfig.brand.logoLight}"]`),
  ).toBeVisible();
  expect(
    await page.locator("header img").evaluate((image) => (image as HTMLImageElement).naturalWidth),
  ).toBeGreaterThan(0);
});
