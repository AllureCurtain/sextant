import { siteConfig, type AppSection } from "../../packages/site-config/src/index";
import { expect, test, type Page, type Response } from "@playwright/test";
import { sql } from "../integration/helpers";

test.beforeEach(async ({ context }) => {
  // Separate fixture visitors in the loopback harness without disabling abuse controls.
  await context.setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
});

async function openSection(page: Page, key: AppSection) {
  if (siteConfig.navigation.app.some((item) => item.key === key)) {
    await page.locator(`aside a[href="/${key}"]`).click();
  } else {
    // Hiding a navigation item does not disable its authenticated route.
    await page.goto(`/${key}`);
  }
}

async function signup(page: Page) {
  const observations: Array<{ path: string; status: number }> = [];
  const observe = (response: Response) => {
    const path = new URL(response.url()).pathname;
    if (path.startsWith("/api/auth/") || response.request().isNavigationRequest())
      observations.push({ path, status: response.status() });
  };
  page.on("response", observe);
  try {
    const email = `browser-${crypto.randomUUID()}@example.test`;
    // Business acceptance uses local fixtures; optional font delivery is not part of signup.
    await page.route("https://fonts.googleapis.com/**", (route) => route.abort());
    await page.goto(process.env.CONTENT_SITE_URL ?? "http://localhost:4322", {
      waitUntil: "domcontentloaded",
    });
    const contentEntry = siteConfig.navigation.content.find((link) => link.to === "$saas");
    if (contentEntry) {
      await page
        .getByRole("navigation", { name: "Content navigation", exact: true })
        .getByRole("link", { name: contentEntry.label, exact: true })
        .click();
    } else {
      await page.goto(process.env.SAAS_SITE_URL ?? "http://localhost:3100");
    }
    await page.locator('a[href="/signup"]').first().click();
    await page.waitForURL(
      new URL("/signup", process.env.SAAS_SITE_URL ?? "http://localhost:3100").href,
    );
    await expect(page.getByRole("button", { name: "Create account", exact: true })).toBeEnabled();
    await page.getByLabel("Name", { exact: true }).fill("Browser Acceptance");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill("Browser-acceptance-7381!");
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    await page.waitForURL(/\/dashboard/);
    await expect(page.getByTestId("credit-balance")).toHaveText("10");
    return email;
  } catch (error) {
    console.log(
      JSON.stringify({
        event: "signup_failure",
        path: new URL(page.url()).pathname,
        observations,
      }),
    );
    throw error;
  } finally {
    page.off("response", observe);
  }
}
for (const item of [
  { code: "credit-pack", button: "Buy credits", amount: "9.00", credits: 110 },
  { code: "pro", button: "Subscribe", amount: "19.00", credits: 1010 },
  { code: "pro-yearly", button: "Subscribe yearly", amount: "190.00", credits: 12010 },
]) {
  test(`${item.code}: content entry, registration, hosted checkout, waiting/current order, credits and usage`, async ({
    page,
  }) => {
    await signup(page);
    await page.goto("/pricing");
    await page.getByRole("button", { name: item.button, exact: true }).click();
    await page.waitForURL(/localhost:3400\/checkout\//);
    await expect(page.getByText(`$${item.amount}`, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: `Pay $${item.amount}`, exact: true }).click();
    await page.waitForURL(/\/dashboard\?order=/);
    await expect(page.getByRole("status")).toHaveText("Waiting for payment confirmation");
    await expect(page.getByRole("status")).toHaveText("Payment confirmed", { timeout: 15_000 });
    await expect(page.getByTestId("credit-balance")).toHaveText(String(item.credits));
    await page.getByRole("button", { name: "Run action", exact: true }).click();
    await expect(page.getByTestId("credit-balance")).toHaveText(String(item.credits - 1));
    await expect(
      page
        .getByRole("table", { name: "Credit ledger", exact: true })
        .getByText("consume · paywalled-action"),
    ).toBeVisible();
    const orderId = new URL(page.url()).searchParams.get("order");
    await page.reload();
    await expect(page.getByRole("status")).toHaveText("Payment confirmed");
    const response = await page.request.get(`/api/orders/${orderId}`);
    expect((await response.json()).order.status).toBe("paid");
    await page.getByRole("button", { name: "Manage billing", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Controlled billing portal" })).toBeVisible();
  });
}

test("cancelled checkout, current-order isolation, login, files and non-admin navigation regressions", async ({
  page,
  browser,
}) => {
  const email = await signup(page);
  await page.goto("/pricing");
  await page.getByRole("button", { name: "Buy credits", exact: true }).click();
  await page.waitForURL(/localhost:3400\/checkout\//);
  await page.getByRole("link", { name: "Cancel checkout" }).click();
  await page.waitForURL(/\/dashboard\?order=/);
  await expect(page.getByRole("status")).toHaveText("Waiting for payment confirmation");
  await expect(page.getByTestId("credit-balance")).toHaveText("10");
  const orderUrl = page.url();
  await expect(page.locator('a[href="/admin"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Account menu", exact: true }).click();
  await page.getByRole("menuitem", { name: "Log out", exact: true }).click();
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("Browser-acceptance-7381!");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
  await expect(page.getByTestId("credit-balance")).toHaveText("10");
  const otherContext = await browser.newContext({
    extraHTTPHeaders: { "CF-Connecting-IP": crypto.randomUUID() },
  });
  try {
    const other = await otherContext.newPage();
    const otherEmail = await signup(other);
    if (process.env.SEXTANT_BUSINESS_AUTH === "true") {
      const sharedVisitor = await browser.newContext();
      let limited = false;
      try {
        for (let attempt = 0; attempt < 31; attempt++) {
          const response = await sharedVisitor.request.get(
            `${process.env.SAAS_SITE_URL}/api/auth/get-session`,
          );
          if (response.status() === 429) {
            limited = true;
            break;
          }
          expect(response.status()).toBe(200);
        }
      } finally {
        await sharedVisitor.close();
      }
      expect(limited).toBe(true);
    }
    const sessionResponse = other.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/auth/get-session",
    );
    await other.goto(orderUrl);
    const response = await sessionResponse;
    expect(response.status()).toBe(200);
    expect((await response.json()).user.email).toBe(otherEmail);
    await expect(other.getByRole("alert")).toContainText("Could not load this order");
  } finally {
    await otherContext.close();
  }
  await page.goto("/settings");
  await page.getByRole("tab", { name: "Files", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "browser.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("browser-file-fixture"),
  });
  await expect(page.getByText("browser.txt", { exact: true })).toBeVisible();
  expect((await page.request.get("/api/files")).status()).toBe(200);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Forbidden", exact: true })).toBeVisible();
  expect((await page.request.get("/api/admin/users")).status()).toBe(403);
});

test("credential forms require hydration and cannot submit passwords through query strings", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const path of ["signup", "login"]) {
    await page.goto(`${process.env.SAAS_SITE_URL}/` + path);
    await expect(page.locator("form")).toHaveAttribute("method", "post");
    await expect(
      page.getByRole("button", {
        name: path === "signup" ? "Create account" : "Log in",
        exact: true,
      }),
    ).toBeDisabled();
  }
  await context.close();
});

test("unconfigured Google sign-in stays disabled on both credential pages", async ({ page }) => {
  for (const path of ["/login", "/signup"]) {
    await page.goto(path);
    await expect(
      page.getByRole("button", { name: "Continue with Google", exact: true }),
    ).toBeDisabled();
  }
});

test("database-seeded admin role opens the actual account and balance view", async ({ page }) => {
  const email = await signup(page);
  const session = await page.request.get("/api/session").then((response) => response.json());
  await sql(`UPDATE "user" SET role='admin' WHERE id='${session.user.id}'`);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Users", exact: true })).toBeVisible();
  const row = page.getByRole("row").filter({ hasText: email });
  await expect(row.getByRole("cell", { name: "admin", exact: true })).toBeVisible();
  await expect(row.getByRole("cell", { name: "10", exact: true })).toBeVisible();
  expect((await page.request.get("/api/admin/users")).status()).toBe(200);
});

test("AI tasks survive refresh and duplicate submission charges once", async ({ page }) => {
  await signup(page);
  await page.goto("/playground");
  await page.getByLabel("Source or question", { exact: true }).fill("SLOW_FIXTURE browser source");
  const generate = page.getByRole("button", { name: "Generate · 1 credit", exact: true });
  await generate.click();
  await expect(page.getByText("summarize · succeeded", { exact: true })).toBeVisible();
  await generate.click();
  await expect(page.getByText("summarize · succeeded", { exact: true })).toHaveCount(1);
  await page.reload();
  await expect(
    page.getByText("Fixture summary: SLOW_FIXTURE browser source", { exact: true }),
  ).toBeVisible();
  expect((await page.request.get("/api/entitlement").then((r) => r.json())).credits).toBe(9);
});

test("failed AI tasks explain recovery and return the reserved credit", async ({ page }) => {
  await signup(page);
  await page.goto("/playground");
  await page.getByLabel("Source or question", { exact: true }).fill("FAIL_FIXTURE browser failure");
  await page.getByRole("button", { name: "Generate · 1 credit", exact: true }).click();
  await expect(page.getByText("summarize · failed", { exact: true })).toBeVisible();
  await expect(page.getByText("Generation could not complete.", { exact: false })).toBeVisible();
  expect((await page.request.get("/api/entitlement").then((r) => r.json())).credits).toBe(10);
});

test("taglines and typed decisions render saved results after refresh", async ({ page }) => {
  await signup(page);
  await page.goto("/playground");
  await page.getByRole("button", { name: "Taglines", exact: true }).click();
  await page
    .getByLabel("Product description", { exact: true })
    .fill("A launch tool for small teams");
  await page.getByRole("button", { name: "Generate · 1 credit", exact: true }).click();
  await expect(page.getByRole("list", { name: "Five taglines" }).getByRole("listitem")).toHaveCount(
    5,
  );
  await page.getByRole("button", { name: "Decision", exact: true }).click();
  await page.getByLabel("Support ticket", { exact: true }).fill("short");
  await page.getByRole("button", { name: "Generate · 1 credit", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("10–4000");
  await page.getByRole("button", { name: "Load sample ticket", exact: true }).click();
  await page.getByLabel("Decision model", { exact: true }).selectOption("clef-flash");
  await page.getByRole("button", { name: "Generate · 1 credit", exact: true }).click();
  await expect(page.getByText("decision · succeeded", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("list", { name: "Five taglines" }).getByRole("listitem")).toHaveCount(
    5,
  );
  await expect(page.getByText("95.0%", { exact: true })).toBeVisible();
  await expect(page.getByText("2.70 / 3", { exact: true })).toBeVisible();
  await expect(page.getByText("Clef Flash model estimates.", { exact: false })).toBeVisible();
  expect((await page.request.get("/api/entitlement").then((r) => r.json())).credits).toBe(8);
});

test("speech offers voice selection, playback and download after refresh", async ({ page }) => {
  await signup(page);
  await page.goto("/playground");
  await page.getByRole("button", { name: "Speech", exact: true }).click();
  await page
    .getByLabel("Text to speak", { exact: true })
    .fill("A short spoken launch announcement.");
  await page.getByLabel("Voice", { exact: true }).selectOption("athena");
  await page.getByRole("button", { name: "Generate · 1 credit", exact: true }).click();
  await expect(page.getByText("speech · succeeded", { exact: true })).toBeVisible();
  await page.reload();
  const audio = page.getByLabel("Saved speech playback", { exact: true });
  await expect(audio).toBeVisible();
  await expect
    .poll(() => audio.evaluate((node) => (node as HTMLAudioElement).readyState))
    .toBeGreaterThanOrEqual(1);
  expect(await audio.evaluate((node) => (node as HTMLAudioElement).duration)).toBeGreaterThan(0);
  await audio.evaluate((node) => (node as HTMLAudioElement).play());
  await expect
    .poll(() => audio.evaluate((node) => (node as HTMLAudioElement).currentTime))
    .toBeGreaterThan(0);
  await expect(
    page.getByRole("link", { name: "Download saved audio", exact: true }),
  ).toHaveAttribute("href", /^\/api\/files\/[\w-]+\/download$/);
  expect((await page.request.get("/api/entitlement").then((r) => r.json())).credits).toBe(9);
});

test("one browser switches accounts without retaining private cache or form values", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await signup(page);
  await page.getByRole("button", { name: "Run action", exact: true }).click();
  await expect(page.getByTestId("credit-balance")).toHaveText("9");
  await openSection(page, "settings");
  await page.getByRole("tab", { name: "Files", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "account-a-only.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("A private data"),
  });
  await expect(page.getByText("account-a-only.txt", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "API Keys", exact: true }).click();
  await page.getByLabel("Key name", { exact: true }).fill("account-a-only-key");
  await page.getByRole("button", { name: "Create key", exact: true }).click();
  await expect(page.getByText("account-a-only-key", { exact: true })).toBeVisible();
  await openSection(page, "playground");
  await page.getByLabel("Source or question", { exact: true }).fill("account-a-only-source");
  await page.getByRole("button", { name: "Generate · 1 credit", exact: true }).click();
  await expect(page.getByText("summarize · succeeded", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Account menu", exact: true }).click();
  await page.getByRole("menuitem", { name: "Log out", exact: true }).click();
  await page.waitForURL(/\/$/);
  // Keep the same document and QueryClient through the complete SPA signup journey.
  await page.locator('a[href="/signup"]').first().click();
  await page.getByLabel("Name", { exact: true }).fill("Account B");
  await page
    .getByLabel("Email", { exact: true })
    .fill(`switch-${crypto.randomUUID()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill("Browser-acceptance-7381!");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
  await expect(page.getByTestId("credit-balance")).toHaveText("10");
  await expect(page.getByText("consume · paywalled-action", { exact: true })).toHaveCount(0);
  await openSection(page, "settings");
  await page.getByRole("tab", { name: "Files", exact: true }).click();
  await expect(page.getByText("account-a-only.txt", { exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: "API Keys", exact: true }).click();
  await expect(page.getByText("No API keys yet.", { exact: true })).toBeVisible();
  await expect(page.getByText("account-a-only-key", { exact: true })).toHaveCount(0);
  await openSection(page, "playground");
  await expect(page.getByLabel("Source or question", { exact: true })).toHaveValue("");
  await expect(page.getByText("summarize · succeeded", { exact: true })).toHaveCount(0);
});

test("account deletion cleans files and signs out through settings", async ({ page }) => {
  const email = await signup(page);
  await openSection(page, "settings");
  await page.getByRole("tab", { name: "Files", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "delete-owned.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Remove with account"),
  });
  await expect(page.getByText("delete-owned.txt", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "Profile", exact: true }).click();
  await page.getByRole("button", { name: "Delete account", exact: true }).click();
  await page.getByRole("button", { name: "Yes, delete my account", exact: true }).click();
  await page.waitForURL(/\/$/);
  expect((await page.request.get("/api/session")).status()).toBe(401);
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("Browser-acceptance-7381!");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByText("Invalid email or password", { exact: true })).toBeVisible();
});

test("checkout waits for the session before choosing the authenticated destination", async ({
  page,
}) => {
  await signup(page);
  let releaseSession!: () => void;
  const held = new Promise<void>((done) => {
    releaseSession = done;
  });
  await page.route("**/api/auth/get-session", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/pricing", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("button", { name: "Sign up & buy", exact: true })).toBeDisabled();
  releaseSession();
  const buy = page.getByRole("button", { name: "Buy credits", exact: true });
  await expect(buy).toBeEnabled();
  await buy.click();
  await page.waitForURL(/localhost:3400\/checkout\//);
  await expect(page.getByRole("button", { name: "Pay $9.00", exact: true })).toBeVisible();
});

test("caption uploads a private image, selects a preset and keeps its result after refresh", async ({
  page,
}) => {
  await signup(page);
  await page.goto("/playground");
  await page.getByRole("button", { name: "Caption", exact: true }).click();
  const generate = page.getByRole("button", { name: "Generate · 1 credit", exact: true });
  await expect(generate).toBeDisabled();
  await page
    .getByLabel("Source image", { exact: true })
    .setInputFiles({ name: "invalid.txt", mimeType: "text/plain", buffer: Buffer.from("invalid") });
  await expect(page.getByRole("alert")).toContainText("JPEG, PNG or WebP");
  await expect(generate).toBeDisabled();
  await page
    .getByLabel("Source image", { exact: true })
    .setInputFiles(new URL("../fixtures/caption.png", import.meta.url).pathname);
  await expect(page.getByRole("status")).toContainText("Ready: caption.png");
  await page.getByLabel("Description style").selectOption("alt-text");
  await generate.click();
  await expect(page.getByText("caption · succeeded", { exact: true })).toBeVisible({
    timeout: 15000,
  });
  await expect(
    page.getByText("A small teal sailboat sits on calm blue water.", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("A small teal sailboat sits on calm blue water.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("9 credits available", { exact: true })).toBeVisible();
});

test("image editing resizes a local source and saves the selected style result", async ({
  page,
}) => {
  await signup(page);
  await page.goto("/playground");
  await page.getByRole("button", { name: "Edit image", exact: true }).click();
  await page.getByLabel("Image model", { exact: true }).selectOption("klein-9b");
  await page.getByLabel("Edit style", { exact: true }).selectOption("watercolor");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 800;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "teal";
    ctx.fillRect(0, 0, 1000, 800);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Source image", { exact: true }).setInputFiles({
    name: "large.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await expect(page.getByRole("status")).toContainText("Ready: large-resized.png");
  await page
    .getByLabel("Edit instructions", { exact: true })
    .fill("Keep the color and make a watercolor painting.");
  await page.getByRole("button", { name: "Generate · 1 credit", exact: true }).click();
  await expect(page.getByText("edit-image · succeeded", { exact: true })).toBeVisible({
    timeout: 15000,
  });
  const result = page.getByRole("img", { name: "Saved generated image", exact: true });
  await expect(result).toBeVisible();
  await expect
    .poll(() => result.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0))
    .toBe(true);
  await page.reload();
  await expect(result).toBeVisible();
  await expect(page.getByText("9 credits available", { exact: true })).toBeVisible();
});

test("search shows safe saved sources, provider choice and explicit empty results", async ({
  page,
}) => {
  await signup(page);
  await page.goto("/playground");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByLabel("Search provider", { exact: true }).selectOption("exa");
  await page.getByLabel("Search query", { exact: true }).fill("Cloudflare Workers");
  await page.getByRole("button", { name: "Generate · 1 credit", exact: true }).click();
  await expect(page.getByText("search · succeeded", { exact: true })).toBeVisible({
    timeout: 15000,
  });
  const link = page
    .getByRole("list", { name: "Search sources" })
    .getByRole("link", { name: "Cloudflare Workers", exact: true });
  await expect(link).toHaveAttribute("href", "https://developers.cloudflare.com/workers/");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await page.reload();
  await expect(link).toBeVisible();
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByLabel("Search query", { exact: true }).fill("EMPTY_FIXTURE");
  await page.getByRole("button", { name: "Generate · 1 credit", exact: true }).click();
  await expect(
    page.getByText("No sources found. Try a different query.", { exact: true }),
  ).toBeVisible({ timeout: 15000 });
});
test("unconfigured search displays setup status and cannot submit", async ({ page }) => {
  await signup(page);
  await page.route("**/api/config", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), aiSearch: false } });
  });
  await page.goto("/playground");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByLabel("Search query", { exact: true }).fill("Cloudflare Workers");
  await expect(page.getByRole("status")).toContainText("Web search is unavailable");
  await expect(
    page.getByRole("button", { name: "Generate · 1 credit", exact: true }),
  ).toBeDisabled();
});

test("search funding failures explain setup, refund credits and allow a fresh attempt", async ({
  page,
}) => {
  await signup(page);
  await page.goto("/playground");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByLabel("Search query", { exact: true }).fill("PAYMENT_FIXTURE");
  await page.getByRole("button", { name: "Generate · 1 credit", exact: true }).click();
  await expect(page.getByText("search · failed", { exact: true })).toBeVisible();
  await expect(page.getByText("Search needs provider access.", { exact: false })).toBeVisible();
  expect((await page.request.get("/api/entitlement").then((r) => r.json())).credits).toBe(10);
  await page.getByRole("button", { name: "Prepare a new attempt", exact: true }).click();
  await page.getByLabel("Search query", { exact: true }).fill("Cloudflare Workers");
  await page.getByRole("button", { name: "Generate · 1 credit", exact: true }).click();
  await expect(page.getByRole("list", { name: "Search sources" })).toBeVisible();
  expect((await page.request.get("/api/entitlement").then((r) => r.json())).credits).toBe(9);
});

test("translation pairs swap independently and saved results retain their language labels", async ({
  page,
}) => {
  await signup(page);
  await page.goto("/playground");
  await page.getByRole("button", { name: "Translate", exact: true }).click();
  const source = page.getByLabel("Source language", { exact: true });
  const target = page.getByLabel("Target language", { exact: true });
  const swap = page.getByRole("button", { name: "Swap languages", exact: true });
  const generate = page.getByRole("button", { name: "Generate · 1 credit", exact: true });
  await expect(source.locator("option")).toHaveCount(11);
  await expect(target.locator("option")).toHaveCount(10);
  await expect(swap).toBeDisabled();
  await page.getByLabel("Source or question", { exact: true }).fill("A small boat.");
  await source.selectOption("en");
  await target.selectOption("en");
  await expect(generate).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("different source");
  await target.selectOption("fr");
  await generate.click();
  await expect(page.getByText("English → French", { exact: true })).toBeVisible();
  await generate.click();
  await expect(page.getByText("translate · succeeded", { exact: true })).toHaveCount(1);
  await swap.click();
  await expect(source).toHaveValue("fr");
  await expect(target).toHaveValue("en");
  await expect(page.getByLabel("Source or question", { exact: true })).toHaveValue("A small boat.");
  await page.getByLabel("Source or question", { exact: true }).fill("Un petit bateau.");
  await generate.click();
  await expect(page.getByText("French → English", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("English → French", { exact: true })).toBeVisible();
  await expect(page.getByText("French → English", { exact: true })).toBeVisible();
  expect((await page.request.get("/api/entitlement").then((r) => r.json())).credits).toBe(8);
});

test("private files show upload policy, purpose folders and stable page navigation", async ({
  page,
}) => {
  await signup(page);
  await page.goto("/settings?tab=files");
  await expect(page.getByText("All extensions allowed.", { exact: false })).toBeVisible();
  await page.getByLabel("Folder for new uploads").fill("../other");
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(page.getByRole("alert")).toContainText("invalid folder");
  await page.getByLabel("Folder for new uploads").fill("product/images");
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  const table = page.getByRole("table", { name: "Private files" });
  await expect(table).toContainText("product/images");
  const session = await (await page.request.get("/api/session")).json();
  const createdAt =
    process.env.SEXTANT_TEST_DATABASE === "postgres" ? "'2023-11-14T22:13:20Z'" : "1700000000000";
  const values = Array.from({ length: 20 }, (_, i) => {
    const id = crypto.randomUUID();
    return `('${id}','${session.user.id}','page-${i}.txt','files/v1/${session.user.id}/${id}','text/plain',1,'ready',0,${createdAt})`;
  });
  await sql(
    `INSERT INTO user_file (id,user_id,name,key,content_type,size_bytes,status,updated_at,created_at) VALUES ${values.join(",")}`,
  );
  await page.reload();
  await expect(table.locator("tbody tr")).toHaveCount(20);
  await page.getByRole("button", { name: "Next files", exact: true }).click();
  await expect(table.locator("tbody tr")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Next files", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Previous files", exact: true }).click();
  await expect(table).toContainText("notes.txt");
});

test("profile avatar retries without duplicate upload, persists, appears in navigation and removes privately", async ({
  page,
}) => {
  await signup(page);
  await page.goto("/settings");
  await page
    .getByLabel("Choose avatar image")
    .setInputFiles({ name: "invalid.txt", mimeType: "text/plain", buffer: Buffer.from("invalid") });
  await page.getByRole("button", { name: "Save avatar", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("PNG, JPEG or WebP");
  await page
    .getByLabel("Choose avatar image")
    .setInputFiles(new URL("../fixtures/caption.png", import.meta.url).pathname);
  await page.route(
    "**/api/account/avatar",
    (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 503, json: { error: "Temporary avatar failure" } })
        : route.continue(),
    { times: 1 },
  );
  await page.getByRole("button", { name: "Save avatar", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("retry saving to reuse it");
  await page.getByRole("button", { name: "Save avatar", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Avatar updated.");
  expect((await (await page.request.get("/api/files")).json()).files).toHaveLength(1);
  await expect(page.getByRole("img", { name: "Profile avatar", exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Account menu", exact: true }).locator("img"),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByRole("img", { name: "Profile avatar", exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page
        .getByRole("img", { name: "Profile avatar", exact: true })
        .evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Remove avatar", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Avatar removed");
  await expect(page.getByRole("img", { name: "Profile avatar", exact: true })).toHaveCount(0);
  expect((await (await page.request.get("/api/files")).json()).files).toHaveLength(1);
  await page.screenshot({
    path: `${process.env.SEXTANT_TEST_RUN}/profile-avatar-settings.png`,
    fullPage: true,
  });
});

test("checkout retains ambiguous request keys and replaces one only after confirmed expiry", async ({
  page,
}) => {
  await signup(page);
  await page.goto("/pricing");
  const keys: string[] = [];
  await page.route("**/api/checkout", async (route) => {
    keys.push(route.request().headers()["idempotency-key"]);
    if (keys.length === 1) return route.abort("failed");
    if (keys.length === 2)
      return route.fulfill({
        status: 503,
        json: { error: "Checkout unavailable; retry your request" },
      });
    if (keys.length === 3)
      return route.fulfill({
        status: 409,
        json: { error: "Payment is awaiting confirmation", retryWithNewKey: false },
      });
    if (keys.length === 4)
      return route.fulfill({
        status: 409,
        json: { error: "Checkout expired. Start a new request to continue", retryWithNewKey: true },
      });
    return route.continue();
  });
  const subscribe = page.getByRole("button", { name: "Subscribe", exact: true });
  for (let attempt = 1; attempt <= 4; attempt++) {
    await subscribe.click();
    await expect.poll(() => keys.length).toBe(attempt);
    await expect(subscribe).toBeEnabled();
    if (attempt > 1) expect(keys[attempt - 1]).toBe(keys[0]);
  }
  await expect(
    page.getByText("Checkout expired. Start a new request to continue", { exact: true }),
  ).toBeVisible();
  await subscribe.click();
  await page.waitForURL(/localhost:3400\/checkout\//);
  expect(keys[4]).not.toBe(keys[0]);
  expect(keys).toHaveLength(5);
});
