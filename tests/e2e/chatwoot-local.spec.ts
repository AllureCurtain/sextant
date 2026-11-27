import { expect, test, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
const settingsFile = process.env.SEXTANT_CHATWOOT_ACCEPTANCE_FILE;
test.skip(!settingsFile, "Requires a dedicated local Chatwoot inbox");
test.use({ ignoreHTTPSErrors: true, actionTimeout: 15_000 });

test("real Chatwoot SDK delivers a reply and clears history across account boundaries", async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  const config = JSON.parse(readFileSync(settingsFile!, "utf8"));
  const api = `https://localhost:3343/api/v1/accounts/${config.account_id}`;
  const headers = { api_access_token: config.access_token };
  await context.setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
  await context.route("https://fonts.googleapis.com/**", (route) => route.abort());
  const bubble = (tab: Page) =>
    tab.locator(".woot--bubble-holder button.woot-widget-bubble:not(.woot--close)");
  const widget = (tab: Page) => tab.frameLocator(".woot-widget-holder iframe");
  const message = `Local acceptance ${crypto.randomUUID()}`;
  await page.goto("/");
  await expect(bubble(page)).toBeVisible({ timeout: 30_000 });
  await bubble(page).click();
  await expect(widget(page).getByRole("button", { name: /Start Conversation/i })).toBeVisible();
  await widget(page)
    .getByRole("button", { name: /Start Conversation/i })
    .click();
  await widget(page).locator("textarea").fill(message);
  await widget(page).locator("textarea").press("Enter");
  await expect(widget(page).getByText(message, { exact: true })).toBeVisible();
  async function findConversation(text: string) {
    let found: { id: number; meta: { sender: { id: number } } } | undefined;
    await expect
      .poll(async () => {
        const r = await context.request.get(api + "/conversations?status=all", { headers });
        expect(r.ok()).toBe(true);
        for (const item of (await r.json()).data.payload) {
          const messages = await (
            await context.request.get(api + `/conversations/${item.id}/messages`, { headers })
          ).json();
          if (messages.payload.some((entry: { content: string }) => entry.content === text)) {
            found = item;
            return true;
          }
        }
        return false;
      })
      .toBe(true);
    return found!;
  }
  const original = await findConversation(message);
  const conversation = original.id;
  const reply = `Operator reply ${crypto.randomUUID()}`;
  const sent = await context.request.post(api + `/conversations/${conversation}/messages`, {
    headers,
    data: { content: reply, message_type: "outgoing", private: false },
  });
  expect(sent.ok()).toBe(true);
  await expect(widget(page).getByText(reply, { exact: true })).toBeVisible({ timeout: 15_000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(widget(page).getByText(reply, { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: process.env.SEXTANT_TEST_RUN! + "/chatwoot-real-mobile.png" });
  await page.setViewportSize({ width: 1280, height: 900 });

  async function signup() {
    await page.locator('a[href="/signup"]').first().click();
    await page.getByLabel("Name", { exact: true }).fill("Local chat acceptance");
    await page
      .getByLabel("Email", { exact: true })
      .fill(`real-chat-${crypto.randomUUID()}@example.test`);
    await page.getByLabel("Password", { exact: true }).fill("Real-chat-acceptance-123!");
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/);
  }
  async function freshConversation(tab: Page, previous: string[]) {
    await expect(bubble(tab)).toBeVisible();
    await bubble(tab).click();
    await expect(widget(tab).getByRole("button", { name: /Start Conversation/i })).toBeVisible();
    for (const value of previous)
      await expect(widget(tab).getByText(value, { exact: true })).toHaveCount(0);
  }
  async function sendMessage(tab: Page, text: string) {
    await widget(tab)
      .getByRole("button", { name: /Start Conversation/i })
      .click();
    await widget(tab).locator("textarea").fill(text);
    await widget(tab).locator("textarea").press("Enter");
    await expect(widget(tab).getByText(text, { exact: true })).toBeVisible();
    return findConversation(text);
  }
  await page.locator(".woot--bubble-holder button.woot--close").click();
  await signup();
  await freshConversation(page, [message, reply]);
  const firstMessage = `Account A ${crypto.randomUUID()}`;
  const firstAccount = await sendMessage(page, firstMessage);
  expect(firstAccount.meta.sender.id).not.toBe(original.meta.sender.id);
  const second = await context.newPage();
  await second.goto("/");
  await freshConversation(second, [message, reply, firstMessage]);
  const secondMessage = `Second tab ${crypto.randomUUID()}`;
  const secondAccount = await sendMessage(second, secondMessage);
  expect(secondAccount.meta.sender.id).not.toBe(firstAccount.meta.sender.id);
  await page.getByRole("button", { name: "Account menu", exact: true }).click();
  await page.getByRole("menuitem", { name: "Log out", exact: true }).click();
  for (const tab of [page, second])
    await freshConversation(tab, [message, reply, firstMessage, secondMessage]);
  await page.locator(".woot--bubble-holder button.woot--close").click();
  await signup();
  for (const tab of [page, second])
    await freshConversation(tab, [message, reply, firstMessage, secondMessage]);
  const finalMessage = `Account B ${crypto.randomUUID()}`;
  const finalAccount = await sendMessage(page, finalMessage);
  expect([
    original.meta.sender.id,
    firstAccount.meta.sender.id,
    secondAccount.meta.sender.id,
  ]).not.toContain(finalAccount.meta.sender.id);
  await page.reload();
  await freshConversation(page, [finalMessage]);
  await page.locator(".woot--bubble-holder button.woot--close").click();
  await page.goto("/");
  await expect(bubble(page)).toBeVisible();
  await page.getByRole("link", { name: "Blog", exact: true }).first().click();
  await expect(bubble(page)).not.toBeVisible();
  await page.goBack();
  await expect(bubble(page)).toBeVisible();
  await expect(page.locator('script[data-sextant-chat="chatwoot"]')).toHaveCount(1);
  writeFileSync(
    process.env.SEXTANT_TEST_RUN! + "/chatwoot-real-result.json",
    JSON.stringify(
      {
        version: config.version ?? "unrecorded",
        actualSdk: true,
        inboxReceipt: true,
        operatorReply: true,
        mobile390: true,
        signupIsolation: true,
        twoTabLogoutIsolation: true,
        secondAccountIsolation: true,
        distinctBackendContacts: true,
        reloadIsolation: true,
        routeVisibility: true,
        completedAt: new Date().toISOString(),
      },
      null,
      2,
    ),
  );
});
