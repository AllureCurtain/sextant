import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, test } from "vitest";
import { api, checkout, origin, provider, register, sql, type Account } from "./helpers";

async function operator() {
  const account = await register();
  await sql(`UPDATE "user" SET role='admin' WHERE id='${account.userId}'`);
  return account;
}
async function createKey(owner: Account, scopes: string[]) {
  const response = await api(owner, "admin/keys", "POST", { name: "Support", days: 1, scopes });
  expect(response.status).toBe(201);
  return response.json() as Promise<{ id: string; secret: string }>;
}
function machine(secret: string, path: string, options: RequestInit = {}) {
  return fetch(`${origin}/api/admin/${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
}
function rpc(
  secret: string,
  method: string,
  params: object = {},
  headers: Record<string, string> = {},
) {
  return machine(secret, "mcp", {
    method: "POST",
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    headers: { Accept: "application/json, text/event-stream", ...headers },
  });
}

test("admin investigations trace a payment, refund, pending order and renewal with bounded redacted metadata", async () => {
  const owner = await operator(),
    customer = await register();
  const order = await checkout(customer);
  const path = `admin/reports/orders?q=${order.orderId}`;
  expect((await api(customer, path)).status).toBe(403);
  const read = async () => (await (await api(owner, path)).json()).rows[0];
  expect(await read()).toMatchObject({ creditStatus: "unsettled", paidCents: null });
  const payment = await provider(`complete/${order.sessionId}`, {});
  expect(await read()).toMatchObject({
    orderId: order.orderId,
    userId: customer.userId,
    paidCents: 900,
    creditStatus: "granted",
    granted: 100,
    grantId: expect.any(String),
  });
  await provider(`refund/${payment.chargeId}`, { amount: 450 });
  const row = await read();
  expect(row).toMatchObject({
    refundedCents: 450,
    reversed: 50,
    creditStatus: "partially_reversed",
    reversalId: expect.any(String),
  });
  expect(
    (await (await api(owner, `admin/reports/revenue?q=${order.orderId}`)).json()).rows,
  ).toEqual([{ payments: 1, paidCents: 900, refundedCents: 450, netCents: 450, currency: "usd" }]);
  const pro = await checkout(customer, "pro");
  const initial = await provider(`complete/${pro.sessionId}`, {});
  await provider(`renew/${initial.subscriptionId}`, {});
  const invoices = await (await api(owner, `admin/reports/orders?q=${pro.orderId}`)).json();
  expect(invoices.rows).toHaveLength(2);
  expect(invoices.rows[0].grantId).not.toBe(invoices.rows[1].grantId);
  const { reports } = await (await api(owner, "admin/reports")).json();
  for (const report of reports) {
    const result = await api(owner, `admin/reports/${report}`);
    expect(result.status, report).toBe(200);
    const page = await result.json();
    expect(page.rows.length).toBeLessThanOrEqual(20);
    expect(JSON.stringify(page)).not.toMatch(
      /@example|checkoutUrl|customerId|inputHash|keyHash|"mail"|"body"|"lease"|"email"/i,
    );
  }
  expect((await api(owner, "admin/reports/orders?cursor=-1")).status).toBe(400);
  expect((await api(owner, "admin/reports/orders?limit=9000")).status).toBe(400);
  await sql(
    `UPDATE credit_ledger SET source_key='orphan-${order.orderId}' WHERE id='${row.grantId}'`,
  );
  expect(await read()).toMatchObject({ creditStatus: "missing_grant" });
  await sql(`UPDATE settled_payment SET credits=0 WHERE order_id='${order.orderId}'`);
  expect(await read()).toMatchObject({ creditStatus: "no_grant_due" });
});

test("session-only key lifecycle, scope intersections, audit, CLI and stateless MCP", async () => {
  const owner = await operator(),
    customer = await register();
  const order = await checkout(customer);
  const body = { name: "Support", scopes: ["orders"], days: 1 };
  expect((await api(customer, "admin/keys", "POST", body)).status).toBe(403);
  expect(
    (await api(owner, "admin/keys", "POST", body, { Origin: "https://other.example" })).status,
  ).toBe(403);
  expect((await api(owner, "admin/keys", "POST", { ...body, scopes: ["audit"] })).status).toBe(400);
  const { secret, id } = await createKey(owner, ["orders"]);
  expect((await (await api(owner, "admin/keys")).text()).includes(secret)).toBe(false);
  expect((await machine(secret, "keys")).status).toBe(403);
  expect(
    (await api(owner, "admin/keys", "POST", body, { Authorization: `Bearer ${secret}` })).status,
  ).toBe(403);
  expect((await machine(secret, "reports/ledger")).status).toBe(404);
  expect((await (await machine(secret, "reports")).json()).reports).toEqual(["orders"]);
  const page = await (await machine(secret, `reports/orders?q=${order.orderId}`)).json();
  expect(page.rows[0].orderId).toBe(order.orderId);
  expect(page.rows[0]).not.toHaveProperty("granted");
  expect((await rpc(secret, "tools/list", {}, { Origin: "null" })).status).toBe(403);
  const init = await rpc(secret, "initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "worker-test", version: "1" },
  });
  expect((await init.json()).result.serverInfo.name).toBe("sextant-admin");
  const list = await (await rpc(secret, "tools/list")).json();
  expect(list.result.tools.map((tool: { name: string }) => tool.name)).toEqual(["admin_orders"]);
  const args = { name: "admin_orders", arguments: { q: order.orderId } };
  const call = await (await rpc(secret, "tools/call", args)).json();
  expect(call.result?.structuredContent).toEqual(page);
  const sse = await rpc(secret, "tools/call", args, { Accept: "text/event-stream" });
  expect(sse.headers.get("content-type")).toContain("text/event-stream");
  expect(await sse.text()).toContain(order.orderId);
  const blocked = await (
    await rpc(secret, "tools/call", { name: "admin_ledger", arguments: {} })
  ).json();
  expect(blocked.error || blocked.result?.isError).toBeTruthy();
  const cli = await promisify(execFile)(
    process.execPath,
    ["packages/admin-cli/src/index.mjs", "orders", "--id", order.orderId],
    { env: { ...process.env, SEXTANT_ADMIN_URL: origin, SEXTANT_ADMIN_KEY: secret } },
  );
  expect(JSON.parse(cli.stdout)).toEqual(page);
  const audit = await (await api(owner, `admin/reports/audit?q=${id}`)).json();
  expect(audit.rows).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ channel: "mcp", operation: "orders" }),
      expect.objectContaining({ channel: "api", operation: "ledger", outcome: "denied" }),
    ]),
  );
  expect(JSON.stringify(audit).includes(secret)).toBe(false);
  expect((await api(owner, "admin/keys/revoke", "POST", { id })).status).toBe(200);
  expect((await rpc(secret, "tools/list")).status).toBe(401);
  expect((await machine(secret, "reports")).status).toBe(403);
});

test("expiry, active operator status and demotion invalidate machine access", async () => {
  const owner = await operator();
  const key = await createKey(owner, ["orders", "ledger"]);
  await sql(`UPDATE admin_api_key SET expires_at=1 WHERE id='${key.id}'`);
  expect((await machine(key.secret, "reports")).status).toBe(403);
  const active = await createKey(owner, ["orders", "ledger"]);
  const other = await operator();
  const change = async (role: string) =>
    api(other, `admin/users/${owner.userId}/actions`, "POST", {
      confirmation: "CONFIRM",
      action: "set-role",
      role,
    });
  expect((await change("user")).status).toBe(200);
  expect((await machine(active.secret, "reports")).status).toBe(403);
  expect((await change("admin")).status).toBe(200);
  expect((await machine(active.secret, "reports")).status).toBe(403);
});

test("restricted admin profiles can inspect permitted reports without acquiring account or key permissions", async () => {
  const user = await register(),
    owner = await operator();
  await sql(`UPDATE "user" SET role='admin,support' WHERE id='${user.userId}'`);
  expect((await api(user, "admin/reports/orders")).status).toBe(200);
  expect((await api(user, "admin/reports/revenue")).status).toBe(404);
  expect((await api(user, "admin/reports/audit")).status).toBe(404);
  expect((await api(user, "admin/users")).status).toBe(403);
  expect(
    (await api(user, "admin/keys", "POST", { name: "Escalation", days: 7, scopes: ["orders"] }))
      .status,
  ).toBe(403);
  const demote = { confirmation: "CONFIRM", action: "set-role", role: "user" };
  expect((await api(user, `admin/users/${owner.userId}/actions`, "POST", demote)).status).toBe(403);
  expect(
    (
      await api(owner, `admin/users/${user.userId}/actions`, "POST", {
        ...demote,
        role: "admin,billing_ops",
      })
    ).status,
  ).toBe(200);
  expect((await api(user, "admin/reports/orders")).status).toBe(403);
});
