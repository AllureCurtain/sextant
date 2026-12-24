import { expect, test } from "vitest";
import { runCli } from "../../packages/admin-cli/src/cli.mjs";
import { api, balance, origin, register, sql, type Account } from "./helpers";

async function operator() {
  const account = await register();
  await sql(`UPDATE "user" SET role='admin' WHERE id='${account.userId}'`);
  return account;
}

async function createAdminKey(owner: Account, scopes: string[], name = "Dual MCP Admin") {
  const response = await api(owner, "admin/keys", "POST", { name, days: 1, scopes });
  expect(response.status).toBe(201);
  return response.json() as Promise<{ id: string; secret: string }>;
}

async function createUserKey(
  user: Account,
  name: string,
  scopes?: string[] | null,
): Promise<{ id: string; key: string; scopes: string[] | null }> {
  const body = scopes === undefined ? { name } : { name, scopes };
  const response = await api(user, "keys", "POST", body);
  expect(response.status).toBe(201);
  return response.json() as Promise<{ id: string; key: string; scopes: string[] | null }>;
}

function mcpCall(
  endpoint: "/api/admin/mcp" | "/api/mcp",
  secret: string | null,
  method: string,
  params: object = {},
  headers: Record<string, string> = {},
) {
  const requestHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "CF-Connecting-IP": crypto.randomUUID(),
    ...headers,
  };
  if (secret !== null) {
    requestHeaders.Authorization = `Bearer ${secret}`;
  }
  return fetch(`${origin}${endpoint}`, {
    method: "POST",
    headers: requestHeaders,
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
}

test("admin MCP supports JSON and SSE tools, resources, L2 writes, L3 approval workflow, and live revocation", async () => {
  const owner = await operator();
  const target = await register();
  expect((await balance(target)).credits).toBe(10);

  const scopes = [
    "overview",
    "users:read",
    "notifications:write",
    "settings:read",
    "settings:write",
    "credits:adjust",
    "approvals:read",
    "orders",
  ];
  const { id: keyId, secret } = await createAdminKey(owner, scopes, "Full Control MCP");

  // GET /api/admin/schema reflects scoped actor and excludes HUMAN_ONLY operations
  const schemaRes = await fetch(`${origin}/api/admin/schema`, {
    headers: {
      Authorization: `Bearer ${secret}`,
      "CF-Connecting-IP": crypto.randomUUID(),
    },
  });
  expect(schemaRes.status).toBe(200);
  const schemaBody = (await schemaRes.json()) as {
    capabilities: Record<string, boolean>;
    actor: { channel: string; keyId: string; keyName: string; scopes: string[] };
    reports: string[];
    operations: Array<{ name: string; kind: string }>;
  };
  expect(schemaBody.actor.channel).toBe("api");
  expect(schemaBody.actor.keyId).toBe(keyId);
  expect(schemaBody.actor.keyName).toBe("Full Control MCP");
  expect(schemaBody.reports).toEqual(["orders"]);
  expect(schemaBody.operations.some((op) => op.kind === "human_only")).toBe(false);
  expect(schemaBody.operations.some((op) => op.name === "credits.adjust")).toBe(true);

  // Initialize and list tools
  const initRes = await mcpCall("/api/admin/mcp", secret, "initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "dual-mcp-test", version: "1.0.0" },
  });
  expect(initRes.status).toBe(200);
  expect((await initRes.json()).result.serverInfo.name).toBe("sextant-admin");

  const toolsRes = await mcpCall("/api/admin/mcp", secret, "tools/list");
  expect(toolsRes.status).toBe(200);
  const toolNames = ((await toolsRes.json()).result.tools as Array<{ name: string }>).map(
    (t) => t.name,
  );
  expect(toolNames).toEqual(
    expect.arrayContaining([
      "admin_overview",
      "admin_users_list",
      "admin_user_get",
      "admin_orders",
      "admin_settings_list",
      "admin_setting_set",
      "admin_notification_send",
      "admin_credits_adjust",
      "admin_approvals_list",
      "admin_approval_get",
    ]),
  );
  // HUMAN_ONLY operations are never registered as MCP tools
  expect(toolNames).not.toContain("admin_user_set_role");
  expect(toolNames).not.toContain("admin_approval_approve");

  // List and read MCP resources
  const resourcesRes = await mcpCall("/api/admin/mcp", secret, "resources/list");
  expect(resourcesRes.status).toBe(200);
  const resourceUris = ((await resourcesRes.json()).result.resources as Array<{ uri: string }>).map(
    (r) => r.uri,
  );
  expect(resourceUris).toEqual(
    expect.arrayContaining([
      "sextant://admin/capabilities",
      "sextant://admin/schema",
      "sextant://admin/overview",
    ]),
  );

  for (const uri of [
    "sextant://admin/capabilities",
    "sextant://admin/schema",
    "sextant://admin/overview",
  ]) {
    const readRes = await mcpCall("/api/admin/mcp", secret, "resources/read", { uri });
    expect(readRes.status).toBe(200);
    const readBody = (await readRes.json()) as {
      result: { contents: Array<{ uri: string; text: string }> };
    };
    expect(readBody.result.contents[0].uri).toBe(uri);
    expect(() => JSON.parse(readBody.result.contents[0].text)).not.toThrow();
  }

  // Call admin_overview over JSON and SSE
  const overviewJsonRes = await mcpCall("/api/admin/mcp", secret, "tools/call", {
    name: "admin_overview",
    arguments: { days: 30 },
  });
  expect(overviewJsonRes.status).toBe(200);
  const overviewJson = (await overviewJsonRes.json()) as {
    result: { isError?: boolean; structuredContent: { window: { days: number } } };
  };
  expect(overviewJson.result.isError).toBeFalsy();
  expect(overviewJson.result.structuredContent.window.days).toBe(30);

  const overviewSseRes = await mcpCall(
    "/api/admin/mcp",
    secret,
    "tools/call",
    { name: "admin_overview", arguments: { days: 7 } },
    { Accept: "text/event-stream" },
  );
  expect(overviewSseRes.status).toBe(200);
  expect(overviewSseRes.headers.get("content-type")).toContain("text/event-stream");
  expect(await overviewSseRes.text()).toContain('"days":7');

  // L2 safe write: admin_notification_send dryRun + execute
  const notifTitle = `MCP Notice ${crypto.randomUUID().slice(0, 8)}`;
  const dryNotifRes = await mcpCall("/api/admin/mcp", secret, "tools/call", {
    name: "admin_notification_send",
    arguments: {
      userId: target.userId,
      type: "info",
      title: notifTitle,
      body: "Dry run preview",
      reason: "mcp dry run test",
      dryRun: true,
    },
  });
  expect(dryNotifRes.status).toBe(200);
  const dryNotif = (await dryNotifRes.json()) as {
    result: {
      isError?: boolean;
      structuredContent: { dryRun: boolean; willRequireApproval: boolean };
    };
  };
  expect(dryNotif.result.isError).toBeFalsy();
  expect(dryNotif.result.structuredContent).toMatchObject({
    dryRun: true,
    willRequireApproval: false,
  });

  const sendNotifRes = await mcpCall("/api/admin/mcp", secret, "tools/call", {
    name: "admin_notification_send",
    arguments: {
      userId: target.userId,
      type: "info",
      title: notifTitle,
      body: "Delivered via Admin MCP",
      reason: "mcp notification test",
      idempotencyKey: `mcp-notif-${crypto.randomUUID()}`,
    },
  });
  expect(sendNotifRes.status).toBe(200);
  const sendNotif = (await sendNotifRes.json()) as {
    result: { isError?: boolean; structuredContent: { ok: boolean; title: string } };
  };
  expect(sendNotif.result.isError).toBeFalsy();
  expect(sendNotif.result.structuredContent).toMatchObject({ ok: true, title: notifTitle });

  const targetNotifs = (await (await api(target, "notifications")).json()) as {
    notifications: Array<{ title: string }>;
  };
  expect(targetNotifs.notifications.some((n) => n.title === notifTitle)).toBe(true);

  // L2 low-risk setting update: announcement_banner
  const bannerText = `MCP Banner ${crypto.randomUUID().slice(0, 8)}`;
  const setBannerRes = await mcpCall("/api/admin/mcp", secret, "tools/call", {
    name: "admin_setting_set",
    arguments: {
      key: "announcement_banner",
      value: { enabled: true, text: bannerText, href: null },
      reason: "mcp banner update",
      idempotencyKey: `mcp-banner-${crypto.randomUUID()}`,
    },
  });
  expect(setBannerRes.status).toBe(200);
  const setBanner = (await setBannerRes.json()) as {
    result: {
      isError?: boolean;
      structuredContent: { ok: boolean; setting: { key: string; version: number } };
    };
  };
  expect(setBanner.result.isError).toBeFalsy();
  expect(setBanner.result.structuredContent.ok).toBe(true);
  expect(setBanner.result.structuredContent.setting.key).toBe("announcement_banner");

  // L3 high-risk write: admin_credits_adjust -> pending_approval -> human session approves
  const creditIdemKey = `mcp-credit-${crypto.randomUUID()}`;
  const adjustRes = await mcpCall("/api/admin/mcp", secret, "tools/call", {
    name: "admin_credits_adjust",
    arguments: {
      userId: target.userId,
      delta: 25,
      reason: "mcp loyalty grant",
      idempotencyKey: creditIdemKey,
    },
  });
  expect(adjustRes.status).toBe(200);
  const adjustBody = (await adjustRes.json()) as {
    result: {
      isError?: boolean;
      structuredContent: {
        status: string;
        approvalId: string;
        operation: string;
        riskTier: string;
      };
    };
  };
  expect(adjustBody.result.isError).toBeFalsy();
  expect(adjustBody.result.structuredContent).toMatchObject({
    status: "pending_approval",
    operation: "credits.adjust",
    riskTier: "L3",
  });
  const approvalId = adjustBody.result.structuredContent.approvalId;
  expect(approvalId).toBeTruthy();

  // Verify requester can inspect their queued approval via MCP
  const getApprovalRes = await mcpCall("/api/admin/mcp", secret, "tools/call", {
    name: "admin_approval_get",
    arguments: { id: approvalId },
  });
  expect(getApprovalRes.status).toBe(200);
  const getApprovalBody = (await getApprovalRes.json()) as {
    result: { structuredContent: { approval: { id: string; status: string } } };
  };
  expect(getApprovalBody.result.structuredContent.approval).toMatchObject({
    id: approvalId,
    status: "pending",
  });

  // Human session approves -> target credits increase from 10 to 35 and audit recorded
  const approveRes = await api(owner, `admin/approvals/${approvalId}/approve`, "POST", {
    note: "approved via dual-mcp test",
  });
  expect(approveRes.status).toBe(200);
  expect((await balance(target)).credits).toBe(35);

  const auditRows = await sql(
    `SELECT channel, operation, outcome FROM admin_audit_log WHERE approval_id='${approvalId}'`,
  );
  expect(auditRows.length).toBeGreaterThanOrEqual(2);
  expect(auditRows).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        channel: "mcp",
        operation: "credits.adjust:request_approval",
        outcome: "ok",
      }),
    ]),
  );

  // Live key revocation immediately breaks subsequent MCP requests
  expect((await api(owner, "admin/keys/revoke", "POST", { id: keyId })).status).toBe(200);
  expect((await mcpCall("/api/admin/mcp", secret, "tools/list")).status).toBe(401);
}, 60_000);

test("product user MCP enforces sk_live scopes, JSON and SSE transport, origin checks, and revocation", async () => {
  const user = await register();
  const admin = await operator();
  expect((await balance(user)).credits).toBe(10);

  const readOnlyKey = await createUserKey(user, "Read Key", ["read"]);
  const unscopedKey = await createUserKey(user, "Full Key", null);
  const adminKey = await createAdminKey(admin, ["overview"], "Wrong Plane Key");

  // Unauthenticated, session-cookie-only, sk_admin_*, and bad Origin are rejected
  expect((await mcpCall("/api/mcp", null, "tools/list")).status).toBe(401);
  expect(
    (await api(user, "mcp", "POST", { jsonrpc: "2.0", id: 1, method: "tools/list" })).status,
  ).toBe(401);
  expect((await mcpCall("/api/mcp", adminKey.secret, "tools/list")).status).toBe(401);
  expect(
    (
      await mcpCall(
        "/api/mcp",
        unscopedKey.key,
        "tools/list",
        {},
        { Origin: "https://evil.example" },
      )
    ).status,
  ).toBe(403);

  // Initialize user MCP server
  const initRes = await mcpCall("/api/mcp", unscopedKey.key, "initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "user-mcp-test", version: "1.0.0" },
  });
  expect(initRes.status).toBe(200);
  expect((await initRes.json()).result.serverInfo.name).toBe("sextant-user");

  // Scoped ["read"] key sees read tools only
  const readTools = (
    (await (await mcpCall("/api/mcp", readOnlyKey.key, "tools/list")).json()).result
      .tools as Array<{
      name: string;
    }>
  ).map((t) => t.name);
  expect(readTools).toEqual(
    expect.arrayContaining([
      "account_entitlement",
      "credits_lots",
      "files_list",
      "orders_list",
      "usage_list",
    ]),
  );
  expect(readTools).not.toContain("credits_consume");
  expect(readTools).not.toContain("ai_task_create");

  // Unscoped key sees all product tools
  const fullTools = (
    (await (await mcpCall("/api/mcp", unscopedKey.key, "tools/list")).json()).result
      .tools as Array<{ name: string }>
  ).map((t) => t.name);
  expect(fullTools).toEqual(
    expect.arrayContaining([
      "account_entitlement",
      "credits_lots",
      "credits_consume",
      "files_list",
      "orders_list",
      "usage_list",
    ]),
  );

  // Free plan allows 2 active keys at a time; revoke unscopedKey before creating creditsOnlyKey
  expect((await api(user, `keys/${unscopedKey.id}`, "DELETE")).status).toBe(200);
  const creditsOnlyKey = await createUserKey(user, "Credits Key", ["credits"]);

  // Scoped ["credits"] key sees entitlement + credit/usage tools only
  const creditsTools = (
    (await (await mcpCall("/api/mcp", creditsOnlyKey.key, "tools/list")).json()).result
      .tools as Array<{ name: string }>
  ).map((t) => t.name);
  expect(creditsTools).toEqual(
    expect.arrayContaining([
      "account_entitlement",
      "credits_lots",
      "credits_consume",
      "usage_list",
    ]),
  );
  expect(creditsTools).not.toContain("orders_list");
  expect(creditsTools).not.toContain("files_list");
  expect(creditsTools).not.toContain("ai_task_create");

  // Exercise account_entitlement, credits_lots, orders_list, files_list, usage_list over JSON
  const entRes = await mcpCall("/api/mcp", readOnlyKey.key, "tools/call", {
    name: "account_entitlement",
    arguments: {},
  });
  expect(entRes.status).toBe(200);
  const entBody = (await entRes.json()) as {
    result: { isError?: boolean; structuredContent: { credits: number; status: string } };
  };
  expect(entBody.result.isError).toBeFalsy();
  expect(entBody.result.structuredContent.credits).toBe(10);

  const lotsRes = await mcpCall("/api/mcp", readOnlyKey.key, "tools/call", {
    name: "credits_lots",
    arguments: {},
  });
  expect(lotsRes.status).toBe(200);
  const lotsBody = (await lotsRes.json()) as {
    result: { isError?: boolean; structuredContent: { credits: number; lots: unknown[] } };
  };
  expect(lotsBody.result.isError).toBeFalsy();
  expect(lotsBody.result.structuredContent.credits).toBe(10);
  expect(Array.isArray(lotsBody.result.structuredContent.lots)).toBe(true);

  const ordersRes = await mcpCall("/api/mcp", readOnlyKey.key, "tools/call", {
    name: "orders_list",
    arguments: {},
  });
  expect(ordersRes.status).toBe(200);
  const ordersBody = (await ordersRes.json()) as {
    result: { isError?: boolean; structuredContent: { orders: unknown[] } };
  };
  expect(ordersBody.result.isError).toBeFalsy();
  expect(Array.isArray(ordersBody.result.structuredContent.orders)).toBe(true);

  const filesRes = await mcpCall("/api/mcp", readOnlyKey.key, "tools/call", {
    name: "files_list",
    arguments: {},
  });
  expect(filesRes.status).toBe(200);
  const filesBody = (await filesRes.json()) as {
    result: { isError?: boolean; structuredContent: { files: unknown[] } };
  };
  expect(filesBody.result.isError).toBeFalsy();
  expect(Array.isArray(filesBody.result.structuredContent.files)).toBe(true);

  // Exercise credits_consume over SSE with idempotencyKey
  const consumeKey = crypto.randomUUID();
  const consumeSseRes = await mcpCall(
    "/api/mcp",
    creditsOnlyKey.key,
    "tools/call",
    { name: "credits_consume", arguments: { idempotencyKey: consumeKey } },
    { Accept: "text/event-stream" },
  );
  expect(consumeSseRes.status).toBe(200);
  expect(consumeSseRes.headers.get("content-type")).toContain("text/event-stream");
  const sseText = await consumeSseRes.text();
  expect(sseText).toContain('"credits":9');
  expect((await balance(user)).credits).toBe(9);

  // Verify usage_list reflects the consumed credit
  const usageRes = await mcpCall("/api/mcp", readOnlyKey.key, "tools/call", {
    name: "usage_list",
    arguments: {},
  });
  expect(usageRes.status).toBe(200);
  const usageBody = (await usageRes.json()) as {
    result: { isError?: boolean; structuredContent: { events: unknown[] } };
  };
  expect(usageBody.result.isError).toBeFalsy();
  expect(Array.isArray(usageBody.result.structuredContent.events)).toBe(true);

  // Revoking sk_live_* key immediately rejects subsequent MCP calls
  expect((await api(user, `keys/${creditsOnlyKey.id}`, "DELETE")).status).toBe(200);
  expect((await mcpCall("/api/mcp", creditsOnlyKey.key, "tools/list")).status).toBe(401);
}, 60_000);

test("sextant-admin CLI runs schema, overview, reports, and L3 approval submission against live Worker", async () => {
  const owner = await operator();
  const target = await register();
  const { secret } = await createAdminKey(
    owner,
    ["overview", "orders", "credits:adjust", "approvals:read"],
    "CLI Integration Key",
  );

  async function execCli(args: string[]) {
    let out = "";
    let err = "";
    const code = await runCli(args, {
      env: { SEXTANT_ADMIN_URL: origin, SEXTANT_ADMIN_KEY: secret },
      stdout: { write: (s: string) => (out += s) },
      stderr: { write: (s: string) => (err += s) },
      isTTY: false,
    });
    return { code, out, err };
  }

  const schemaRun = await execCli(["schema", "--op", "credits.adjust"]);
  expect(schemaRun.code).toBe(0);
  const schemaData = JSON.parse(schemaRun.out) as {
    actor: { keyName: string };
    operations: Array<{ name: string }>;
  };
  expect(schemaData.actor.keyName).toBe("CLI Integration Key");
  expect(schemaData.operations.map((o) => o.name)).toEqual(["credits.adjust"]);

  const overviewRun = await execCli(["overview", "--days", "7"]);
  expect(overviewRun.code).toBe(0);
  expect(JSON.parse(overviewRun.out).window.days).toBe(7);

  const adjustRun = await execCli([
    "credits",
    "adjust",
    "--user",
    target.userId,
    "--delta",
    "15",
    "--reason",
    "CLI integration grant",
  ]);
  expect(adjustRun.code).toBe(4);
  const pending = JSON.parse(adjustRun.out) as { status: string; approvalId: string };
  expect(pending.status).toBe("pending_approval");
  expect(pending.approvalId).toBeTruthy();

  const inspectApproval = await execCli(["approvals", "get", pending.approvalId]);
  expect(inspectApproval.code).toBe(0);
  expect(JSON.parse(inspectApproval.out).approval.status).toBe("pending");
}, 60_000);
