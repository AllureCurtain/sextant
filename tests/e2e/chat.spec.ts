import { expect, test, type BrowserContext, type Page } from "@playwright/test";
test.skip(process.env.SEXTANT_CHAT_TEST !== "true", "Dedicated controlled chat fixture only");
const chat = {
  provider: "chatwoot",
  baseUrl: "https://chat.example.test",
  websiteToken: "fixture_inbox_token",
  position: "right",
  includePaths: ["/"],
  excludePaths: ["/blog"],
};
const sdk = `
window.__chat = { runs: 0, resets: 0, messages: [], calls: [] };
window.chatwootSDK = { run(options) {
  if (window.$chatwoot) return;
  window.__chat.runs++; window.__chat.options = options;
  const holder = document.createElement('div'); holder.className = 'woot-widget-holder';
  holder.style.cssText = 'position:fixed;bottom:80px;right:16px;width:calc(100vw - 32px);max-width:320px;background:white;color:black;padding:16px;z-index:9999';
  holder.innerHTML = '<h2>Support fixture</h2><input aria-label="Support message"><button>Send fixture</button><p role="status"></p>';
  const bubble = document.createElement('button'); bubble.className = 'woot--bubble-holder'; bubble.textContent = 'Open support'; bubble.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:9999';
  holder.hidden = true; bubble.onclick = () => { holder.hidden = !holder.hidden; };
  holder.querySelector('button').onclick = () => { const value = holder.querySelector('input').value; window.__chat.messages.push(value); holder.querySelector('p').textContent = 'Fixture reply: ' + value; };
  document.body.append(holder, bubble);
  window.$chatwoot = {
    hasLoaded: true,
    reset() { window.__chat.resets++; this.hasLoaded = false; holder.hidden = true; holder.querySelector('p').textContent = ''; holder.querySelector('input').value = ''; window.__chat.messages = []; setTimeout(() => { this.hasLoaded = true; }, 20); },
    toggle(state) { if (state === 'close') holder.hidden = true; },
    toggleBubbleVisibility(state) { bubble.hidden = state === 'hide'; },
  };
  window.dispatchEvent(new Event('chatwoot:ready'));
} };
`;
async function setup(context: BrowserContext, config: unknown = chat, script = sdk) {
  await context.setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
  await context.route("**/api/config", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ json: { ...(await response.json()), chat: config } });
  });
  await context.route("https://chat.example.test/**", (route) =>
    route.fulfill({ contentType: "application/javascript", body: script }),
  );
  await context.route("https://fonts.googleapis.com/**", (route) => route.abort());
}
async function resets(page: Page) {
  return page.evaluate(() => (window as unknown as { __chat: { resets: number } }).__chat.resets);
}
async function signup(page: Page) {
  await page.goto("/signup");
  await page.getByLabel("Name", { exact: true }).fill("Chat fixture");
  await page.getByLabel("Email", { exact: true }).fill(`chat-${crypto.randomUUID()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill("Chat-fixture-password-7381!");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
}
for (const config of [{ provider: "none" }, { ...chat, baseUrl: "javascript:alert(1)" }]) {
  test(`${config.provider} ${"baseUrl" in config ? "invalid" : "disabled"} never loads a provider`, async ({
    page,
    context,
  }) => {
    await setup(context, config);
    let requests = 0;
    page.on("request", (req) => {
      if (/chat\.example|crisp\.chat/.test(req.url())) requests++;
    });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.getByRole("link", { name: "Blog", exact: true }).first().click();
    await expect(page).toHaveURL((url) => url.pathname === "/blog");
    expect(requests).toBe(0);
    await expect(page.locator("script[data-sextant-chat]")).toHaveCount(0);
  });
}
test("one anonymous widget, route visibility and mobile fixture interaction", async ({
  page,
  context,
}) => {
  await setup(context);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Open support" })).toBeVisible();
  await page.getByRole("button", { name: "Open support" }).click();
  await page.getByLabel("Support message").fill("Controlled test only");
  await page.getByRole("button", { name: "Send fixture" }).click();
  await expect(page.getByRole("status")).toContainText("Fixture reply: Controlled test only");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("link", { name: "Blog", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Open support" })).not.toBeVisible();
  await page.goBack();
  await expect(page.getByRole("button", { name: "Open support" })).toBeVisible();
  await expect(page.locator('script[data-sextant-chat="chatwoot"]')).toHaveCount(1);
  const data = await page.evaluate(() => (window as unknown as { __chat: unknown }).__chat);
  expect(data).toMatchObject({ runs: 1, options: { websiteToken: "fixture_inbox_token" } });
  expect(JSON.stringify(data)).not.toMatch(/email|userId|identifier/);
});
test("signup, logout and another account clear the conversation in both tabs", async ({
  page,
  context,
}) => {
  await setup(context);
  await signup(page);
  await expect(page.getByRole("button", { name: "Open support" })).toBeVisible();
  const second = await context.newPage();
  await second.goto("/");
  await expect(second.getByRole("button", { name: "Open support" })).toBeVisible();
  for (const tab of [page, second]) {
    await tab.getByRole("button", { name: "Open support" }).click();
    await tab.getByLabel("Support message").fill("Previous account");
    await tab.getByRole("button", { name: "Send fixture" }).click();
  }
  const before = [await resets(page), await resets(second)];
  await page.getByRole("button", { name: "Account menu", exact: true }).click();
  await page.getByRole("menuitem", { name: "Log out", exact: true }).click();
  await expect.poll(() => resets(page)).toBeGreaterThan(before[0]);
  await expect.poll(() => resets(second)).toBeGreaterThan(before[1]);
  for (const tab of [page, second]) {
    await expect(tab.getByRole("button", { name: "Open support" })).toBeVisible();
    await tab.getByRole("button", { name: "Open support" }).click();
    await expect(tab.getByLabel("Support message")).toHaveValue("");
    await expect(tab.locator('.woot-widget-holder [role="status"]')).toHaveText("");
  }
  const prior = await resets(second);
  await signup(page);
  await expect.poll(() => resets(second)).toBeGreaterThan(prior);
});
test("late SDK load uses the current account boundary and failure does not block navigation", async ({
  page,
  context,
}) => {
  await setup(context);
  let release!: () => void;
  const paused = new Promise<void>((done) => (release = done));
  await page.route("https://chat.example.test/packs/js/sdk.js", async (route) => {
    await paused;
    await route.fulfill({ contentType: "application/javascript", body: sdk });
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => window.dispatchEvent(new Event("sextant:chat-reset")));
  release();
  await expect(page.getByRole("button", { name: "Open support" })).toBeVisible();
  expect(await resets(page)).toBeGreaterThanOrEqual(1);
  await page.unroute("https://chat.example.test/packs/js/sdk.js");
  await page.route("https://chat.example.test/**", (route) => route.abort());
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.reload();
  await page.getByRole("link", { name: "Blog", exact: true }).first().click();
  await expect(page).toHaveURL((url) => url.pathname === "/blog");
  expect(errors).toEqual([]);
});
test("legacy Crisp config loads once and receives reset and visibility commands", async ({
  page,
  context,
}) => {
  await setup(context, undefined);
  await context.unroute("**/api/config");
  await context.route("**/api/config", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    delete data.chat;
    await route.fulfill({ json: { ...data, crisp: "00000000-0000-4000-8000-000000000001" } });
  });
  await context.route("https://client.crisp.chat/**", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `const q=window.$crisp;window.__crispCalls=[];const callbacks={};window.$crisp={push(item){window.__crispCalls.push(item.slice(0,2));if(item[0]==='on')callbacks[item[1]]=item[2];if(item[1]==='session:reset')setTimeout(()=>callbacks['session:loaded']?.(crypto.randomUUID()),10);}};q.forEach(i=>window.$crisp.push(i));setTimeout(()=>callbacks['session:loaded']?.('old'),10);`,
    }),
  );
  await page.goto("/");
  await expect(page.locator('script[data-sextant-chat="crisp"]')).toHaveCount(1);
  await expect
    .poll(() =>
      page.evaluate(() =>
        JSON.stringify((window as unknown as { __crispCalls: unknown }).__crispCalls),
      ),
    )
    .toContain("session:reset");
  await page.evaluate(() => window.dispatchEvent(new Event("sextant:chat-reset")));
  await page.getByRole("link", { name: "Blog", exact: true }).first().click();
  await expect(page.locator('script[data-sextant-chat="crisp"]')).toHaveCount(1);
  await expect(page.locator('script[data-sextant-chat="chatwoot"]')).toHaveCount(0);
});
