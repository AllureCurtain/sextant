import { expect, test } from "vitest";
import { capabilities, apiCapability } from "../../packages/site-config/src/index";
import { commerce } from "../../apps/saas/src/config/commerce";
import { api, balance, checkout, emit, origin, provider, register } from "./helpers";

test("configured modules govern direct API access, core auth and readiness", async () => {
  const account = await register();
  expect((await api(account, "session")).status).toBe(200);
  const config = await fetch(`${origin}/api/config`).then((r) => r.json());
  expect(config.capabilities).toEqual(capabilities);
  expect(config.stripe).toBe(capabilities.billing);
  expect((await balance(account)).credits).toBe(capabilities.credits ? commerce.signupCredits : 0);
  for (const [path, method] of [
    ["checkout", "POST"],
    ["products", "GET"],
    ["orders", "GET"],
    ["billing-portal", "POST"],
    ["webhooks/stripe", "POST"],
    ["credits/consume", "POST"],
    ["credits/ledger", "GET"],
    ["usage", "GET"],
    ["keys", "GET"],
    ["files", "GET"],
    ["files/upload", "POST"],
    ["account/avatar", "GET"],
    ["ai/tasks", "POST"],
    ["cache/probe", "GET"],
    ["newsletter/subscribe", "POST"],
  ]) {
    const module = apiCapability(`/api/${path}`)!;
    if (!capabilities[module]) {
      const anonymous = await fetch(`${origin}/api/${path}`, {
        method,
        headers: { "Content-Type": "application/json" },
        ...(method === "POST" ? { body: "{}" } : {}),
      });
      expect(anonymous.status, `anonymous ${path}`).toBe(404);
      const response = await api(account, path, method, method === "POST" ? {} : undefined);
      expect(response.status, path).toBe(404);
      expect(await response.json()).toEqual({ error: "feature unavailable" });
    }
  }
  const ready = await fetch(`${origin}/api/ready`, {
    headers: { Authorization: "Bearer isolated-test-monitor-token-738194720145" },
  });
  expect(ready.status).toBe(200);
  expect((await ready.json()).capabilities).toEqual(capabilities);
  if (capabilities.apiKeys) {
    const limits = commerce.plans.free.apiKeys;
    for (let i = 0; i < limits; i++)
      expect((await api(account, "keys", "POST", { name: `Key ${i}` })).status).toBe(201);
    expect((await api(account, "keys", "POST", { name: "Over limit" })).status).toBe(409);
  }
  if (capabilities.files) {
    const limits = (await balance(account)).limits;
    const upload = () => {
      const data = new FormData();
      data.set("file", new Blob(["private fixture"]), "fixture.txt");
      const headers = new Headers(account.headers);
      headers.delete("Content-Type");
      return fetch(`${origin}/api/files/upload`, { method: "POST", headers, body: data });
    };
    for (let i = 0; i < limits.storageFiles; i++) expect((await upload()).status).toBe(201);
    expect((await upload()).status).toBe(409);
    const outsider = await register();
    const files = await api(account, "files").then((r) => r.json());
    expect((await api(outsider, `files/${files.files[0].id}/download`)).status).toBe(404);
  }
});

test("active configured products settle with the selected plan and invoice interval", async () => {
  if (!capabilities.billing) return;
  for (const product of commerce.products.filter((p) => p.active)) {
    const account = await register();
    const order = await checkout(account, product.code);
    const paid = await provider(`complete/${order.sessionId}`, { deliver: true });
    const initial = capabilities.credits ? commerce.signupCredits : 0;
    expect((await balance(account)).credits).toBe(initial + product.credits);
    const snapshot = await api(account, `orders/${order.orderId}`).then((r) => r.json());
    expect(snapshot.order).toMatchObject({
      planId: product.planId,
      interval: product.interval,
      amountCents: product.amountCents,
      currency: product.currency,
      status: "paid",
    });
    if (product.mode === "subscription") {
      expect((await balance(account)).plan).toBe(product.planId);
      expect((await balance(account)).limits.apiKeys).toBe(commerce.plans[product.planId!].apiKeys);
      const renewal = await provider(`renew/${paid.subscriptionId}`, { deliver: false });
      await emit("invoice.paid", renewal.invoiceId);
      await emit("invoice.payment_succeeded", renewal.invoiceId);
      expect((await balance(account)).credits).toBe(initial + product.credits * 2);
    }
  }
});

test("enabled AI executes a saved task; disabled AI cannot reserve credits", async () => {
  const account = await register();
  const before = (await balance(account)).credits;
  const response = await api(
    account,
    "ai/tasks",
    "POST",
    { kind: "summarize", text: "A small test product helps people finish their work." },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  if (!capabilities.ai) {
    expect(response.status).toBe(404);
    expect((await balance(account)).credits).toBe(before);
    return;
  }
  expect(response.status).toBe(202);
  const task = await response.json();
  await expect
    .poll(async () => (await api(account, `ai/tasks/${task.id}`).then((r) => r.json())).status)
    .toBe("succeeded");
  expect((await balance(account)).credits).toBe(before - 1);
});
