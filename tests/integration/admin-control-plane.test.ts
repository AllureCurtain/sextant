import { expect, test } from "vitest";
import { api, balance, checkout, origin, provider, register, sql, type Account } from "./helpers";

async function operator() {
  const account = await register();
  await sql(`UPDATE "user" SET role='admin' WHERE id='${account.userId}'`);
  return account;
}

async function createKey(owner: Account, scopes: string[], name = "Control Plane Agent") {
  const response = await api(owner, "admin/keys", "POST", { name, days: 1, scopes });
  expect(response.status).toBe(201);
  return response.json() as Promise<{ id: string; secret: string }>;
}

function machine(secret: string, path: string, options: RequestInit = {}) {
  return fetch(`${origin}/api/admin/${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
      "CF-Connecting-IP": crypto.randomUUID(),
      ...options.headers,
    },
  });
}

test("idempotency replay, payload-hash 409 conflict, dryRun, and redacted cache secret exclusion", async () => {
  const owner = await operator();
  const { secret } = await createKey(owner, ["redemptions:write", "redemptions:read"]);

  const payload = {
    name: `Promo-${crypto.randomUUID().slice(0, 8)}`,
    credits: 50,
    maxTotalClaims: 2,
    maxPerUser: 1,
  };

  // Missing Idempotency-Key on agent write -> 400
  const missingKeyRes = await machine(secret, "redemption-codes", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  expect(missingKeyRes.status).toBe(400);

  // dryRun: true -> 200 without persisting any redemption code
  const dryRunRes = await machine(secret, "redemption-codes", {
    method: "POST",
    body: JSON.stringify({ ...payload, dryRun: true }),
  });
  expect(dryRunRes.status).toBe(200);
  const dryRunBody = await dryRunRes.json();
  expect(dryRunBody).toMatchObject({
    dryRun: true,
    willRequireApproval: false,
  });
  const afterDryRun = await sql(
    `SELECT id FROM credit_redemption_code WHERE name='${payload.name}'`,
  );
  expect(afterDryRun).toHaveLength(0);

  // Mint bounded code with Idempotency-Key K1 -> 201
  const idemKey = `idem-redeem-${crypto.randomUUID()}`;
  const createRes = await machine(secret, "redemption-codes", {
    method: "POST",
    headers: { "Idempotency-Key": idemKey },
    body: JSON.stringify(payload),
  });
  expect(createRes.status).toBe(201);
  const created = (await createRes.json()) as {
    code: string;
    record: { id: string; name: string; credits: number };
  };
  expect(created.code).toMatch(/^SXT-/);
  expect(created.record.name).toBe(payload.name);
  expect(created.record.credits).toBe(50);

  // Replay SAME K1 + SAME payload -> 201, Idempotency-Replayed: true, redacted secret
  const replayRes = await machine(secret, "redemption-codes", {
    method: "POST",
    headers: { "Idempotency-Key": idemKey },
    body: JSON.stringify(payload),
  });
  expect(replayRes.status).toBe(201);
  expect(replayRes.headers.get("Idempotency-Replayed")).toBe("true");
  const replayed = (await replayRes.json()) as Record<string, unknown>;
  expect(replayed.codeRedacted).toBe(true);
  expect(replayed).not.toHaveProperty("code");

  // Verify raw code is never persisted in admin_idempotency or admin_audit_log
  const idemRows = await sql(
    `SELECT response_json FROM admin_idempotency WHERE idempotency_key='${idemKey}'`,
  );
  expect(idemRows.length).toBeGreaterThanOrEqual(1);
  expect(JSON.stringify(idemRows)).not.toContain(created.code);

  const auditRows = await sql(
    `SELECT before_json, after_json, reason FROM admin_audit_log WHERE idempotency_key='${idemKey}'`,
  );
  expect(JSON.stringify(auditRows)).not.toContain(created.code);

  // Reuse SAME K1 + DIFFERENT payload -> 409 conflict
  const conflictRes = await machine(secret, "redemption-codes", {
    method: "POST",
    headers: { "Idempotency-Key": idemKey },
    body: JSON.stringify({ ...payload, credits: 60 }),
  });
  expect(conflictRes.status).toBe(409);
  const conflictBody = (await conflictRes.json()) as { code?: string };
  expect(conflictBody.code).toBe("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD");
}, 60_000);

test("solo-founder L3 approval, retry dedup, single-lease execution, HUMAN_ONLY guard, credit debt, user actions and settings lock", async () => {
  const owner = await operator();
  const target = await register();
  // Initialize target's entitlement (10 signup credits)
  expect((await balance(target)).credits).toBe(10);

  // Split across two keys for the same owner to stay well below per-key 10/min mutation limit
  const { secret: opsSecret } = await createKey(
    owner,
    ["credits:adjust", "users:write", "approvals:read"],
    "Ops L3 Agent",
  );
  const { secret: settingsSecret } = await createKey(
    owner,
    ["settings:write", "settings:read", "approvals:read"],
    "Settings Agent",
  );

  // Agent requests L3 credit adjustment -> 202 pending_approval
  const kL3 = `idem-l3-${crypto.randomUUID()}`;
  const creditPayload = {
    userId: target.userId,
    delta: 50,
    reason: "promo grant",
  };
  const queueRes = await machine(opsSecret, "credits/adjust", {
    method: "POST",
    headers: { "Idempotency-Key": kL3 },
    body: JSON.stringify(creditPayload),
  });
  expect(queueRes.status).toBe(202);
  const queued = (await queueRes.json()) as { status: string; approvalId: string };
  expect(queued.status).toBe("pending_approval");
  expect(queued.approvalId).toBeTruthy();

  // Agent retries SAME request + SAME K_L3 -> 202 replay with exact same approvalId
  const retryRes = await machine(opsSecret, "credits/adjust", {
    method: "POST",
    headers: { "Idempotency-Key": kL3 },
    body: JSON.stringify(creditPayload),
  });
  expect(retryRes.status).toBe(202);
  expect(retryRes.headers.get("Idempotency-Replayed")).toBe("true");
  const retried = (await retryRes.json()) as { approvalId: string };
  expect(retried.approvalId).toBe(queued.approvalId);

  const approvalRows = await sql(`SELECT id FROM admin_approval WHERE idempotency_key='${kL3}'`);
  expect(approvalRows).toHaveLength(1);

  // HUMAN_ONLY guards: agent cannot approve L3 requests or change user roles
  const agentApproveRes = await machine(opsSecret, `approvals/${queued.approvalId}/approve`, {
    method: "POST",
    body: JSON.stringify({ note: "attempt self-approve via key" }),
  });
  expect(agentApproveRes.status).toBe(403);

  const agentSetRoleRes = await machine(opsSecret, `users/${target.userId}/actions`, {
    method: "POST",
    headers: { "Idempotency-Key": `idem-role-${crypto.randomUUID()}` },
    body: JSON.stringify({ action: "set-role", role: "admin", confirmation: "CONFIRM" }),
  });
  expect(agentSetRoleRes.status).toBe(403);

  // Solo founder approves via human session -> 200 executed, target has 60 credits
  const approveRes = await api(owner, `admin/approvals/${queued.approvalId}/approve`, "POST", {
    note: "approved by founder",
  });
  expect(approveRes.status).toBe(200);
  const approvedBody = (await approveRes.json()) as {
    ok: boolean;
    approval: { status: string };
  };
  expect(approvedBody.approval.status).toBe("executed");
  expect((await balance(target)).credits).toBe(60);

  const ledgerRows = await sql(
    `SELECT kind, source_key FROM credit_ledger WHERE source_key='approval:${queued.approvalId}'`,
  );
  expect(ledgerRows).toHaveLength(1);
  expect(ledgerRows[0]).toMatchObject({
    kind: "admin_grant",
    source_key: `approval:${queued.approvalId}`,
  });

  // Second approve attempt -> 409 and credits remain 60
  const secondApprove = await api(owner, `admin/approvals/${queued.approvalId}/approve`, "POST", {
    note: "duplicate approve",
  });
  expect(secondApprove.status).toBe(409);
  expect((await balance(target)).credits).toBe(60);

  // Human admin credit debit: allowDebt=false -> 409; allowDebt=true -> 200 with debtAfter=10
  const rejectDebtRes = await api(owner, "admin/credits/adjust", "POST", {
    userId: target.userId,
    delta: -500,
    reason: "debit without debt allowed",
    allowDebt: false,
  });
  expect(rejectDebtRes.status).toBe(409);

  const allowDebtRes = await api(owner, "admin/credits/adjust", "POST", {
    userId: target.userId,
    delta: -70,
    reason: "chargeback debit with debt allowed",
    allowDebt: true,
  });
  expect(allowDebtRes.status).toBe(200);
  const allowDebtBody = (await allowDebtRes.json()) as {
    balanceAfter: number;
    debtAfter: number;
  };
  expect(allowDebtBody.balanceAfter).toBe(0);
  expect(allowDebtBody.debtAfter).toBe(10);

  // Agent requests users.ban on target -> 202; human owner approves -> 200; target session invalidated
  const banReqRes = await machine(opsSecret, `users/${target.userId}/actions`, {
    method: "POST",
    headers: { "Idempotency-Key": `idem-ban-${crypto.randomUUID()}` },
    body: JSON.stringify({
      action: "ban",
      reason: "policy violation",
      expiresInDays: 7,
      confirmation: "CONFIRM",
    }),
  });
  expect(banReqRes.status).toBe(202);
  const banQueued = (await banReqRes.json()) as { approvalId: string };
  const banApproveRes = await api(
    owner,
    `admin/approvals/${banQueued.approvalId}/approve`,
    "POST",
    { note: "confirm ban" },
  );
  expect(banApproveRes.status).toBe(200);
  expect((await api(target, "entitlement")).status).toBe(401);

  // Agent requests users.ban on owner (self-ban) -> 202; human owner cannot self-ban -> 409
  const selfBanReqRes = await machine(opsSecret, `users/${owner.userId}/actions`, {
    method: "POST",
    headers: { "Idempotency-Key": `idem-selfban-${crypto.randomUUID()}` },
    body: JSON.stringify({
      action: "ban",
      reason: "accidental self-ban",
      expiresInDays: 1,
      confirmation: "CONFIRM",
    }),
  });
  expect(selfBanReqRes.status).toBe(202);
  const selfBanQueued = (await selfBanReqRes.json()) as { approvalId: string };
  const selfBanApproveRes = await api(
    owner,
    `admin/approvals/${selfBanQueued.approvalId}/approve`,
    "POST",
    { note: "try self ban" },
  );
  expect(selfBanApproveRes.status).toBe(409);
  // Owner session remains active
  expect((await api(owner, "entitlement")).status).toBe(200);

  // Agent updates announcement_banner (L2 safe write) -> 200, version 1
  const bannerRes = await machine(settingsSecret, "settings/announcement_banner", {
    method: "PUT",
    headers: { "Idempotency-Key": `idem-banner1-${crypto.randomUUID()}` },
    body: JSON.stringify({
      value: { enabled: true, text: "Scheduled maintenance tonight", href: null },
      reason: "publish banner",
    }),
  });
  expect(bannerRes.status).toBe(200);
  const bannerBody = (await bannerRes.json()) as { setting: { version: number } };
  expect(bannerBody.setting.version).toBeGreaterThanOrEqual(1);

  // Updating again with stale expectedVersion: 0 -> 409 version conflict
  const conflictSettingRes = await machine(settingsSecret, "settings/announcement_banner", {
    method: "PUT",
    headers: { "Idempotency-Key": `idem-banner2-${crypto.randomUUID()}` },
    body: JSON.stringify({
      value: { enabled: false, text: "", href: null },
      expectedVersion: 0,
      reason: "stale version write",
    }),
  });
  expect(conflictSettingRes.status).toBe(409);

  // Agent updates maintenance_mode (L3) -> 202 pending_approval; human approves -> 200
  const maintReqRes = await machine(settingsSecret, "settings/maintenance_mode", {
    method: "PUT",
    headers: { "Idempotency-Key": `idem-maint-${crypto.randomUUID()}` },
    body: JSON.stringify({
      value: { enabled: true, message: "Upgrading DB" },
      reason: "enable maintenance mode",
    }),
  });
  expect(maintReqRes.status).toBe(202);
  const maintQueued = (await maintReqRes.json()) as { approvalId: string };
  const maintApproveRes = await api(
    owner,
    `admin/approvals/${maintQueued.approvalId}/approve`,
    "POST",
    { note: "approve maintenance" },
  );
  expect(maintApproveRes.status).toBe(200);

  const settingsListRes = await machine(settingsSecret, "settings");
  expect(settingsListRes.status).toBe(200);
  const settingsList = (await settingsListRes.json()) as {
    settings: Array<{ key: string; value: { enabled?: boolean }; version: number }>;
  };
  const maintSetting = settingsList.settings.find((item) => item.key === "maintenance_mode");
  expect(maintSetting).toBeDefined();
  expect(maintSetting?.value.enabled).toBe(true);
  expect(maintSetting?.version).toBeGreaterThanOrEqual(1);

  // Unknown setting key -> 404
  const unknownKeyRes = await machine(settingsSecret, "settings/STRIPE_SECRET_KEY", {
    method: "PUT",
    headers: { "Idempotency-Key": `idem-unknown-${crypto.randomUUID()}` },
    body: JSON.stringify({
      value: { enabled: true },
      reason: "should fail",
    }),
  });
  expect(unknownKeyRes.status).toBe(404);
}, 60_000);

test("overview KPI parity: contracted list MRR vs actual receipts and AI reserve/release net consumption", async () => {
  const owner = await operator();
  const customer = await register();
  const { secret } = await createKey(owner, ["overview"]);

  // Settle a Pro subscription order
  const pro = await checkout(customer, "pro");
  await provider(`complete/${pro.sessionId}`, {});

  // Consume 1 direct credit
  const consumeRes = await api(
    customer,
    "credits/consume",
    "POST",
    { action: "overview-test" },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(consumeRes.status).toBe(200);

  // Insert one reserve (-1) + matching release (+1) and one settled reserve (-1) in credit_ledger
  const now = Date.now();
  const t1 = crypto.randomUUID();
  const t2 = crypto.randomUUID();
  await sql(
    `INSERT INTO credit_ledger (id, user_id, amount, kind, source_key, action, created_at)
       VALUES ('reserve:${t1}', '${customer.userId}', -1, 'reserve', 'reserve:${t1}', 'ai-summarize', ${now})`,
  );
  await sql(
    `INSERT INTO credit_ledger (id, user_id, amount, kind, source_key, action, created_at)
       VALUES ('settle:${t1}', '${customer.userId}', 1, 'release', 'settle:${t1}', 'ai-summarize', ${now + 1})`,
  );
  await sql(
    `INSERT INTO credit_ledger (id, user_id, amount, kind, source_key, action, created_at)
       VALUES ('reserve:${t2}', '${customer.userId}', -1, 'reserve', 'reserve:${t2}', 'ai-summarize', ${now + 2})`,
  );

  const humanRes = await api(owner, "admin/overview?days=30");
  expect(humanRes.status).toBe(200);
  const humanOverview = (await humanRes.json()) as {
    subscriptions?: Array<{ currency: string; contractedListMrrCents: number }>;
    revenue?: { byCurrency: Array<{ currency: string; netCents: number }> };
    credits?: {
      flow: {
        directConsumed: number;
        aiReserved: number;
        aiReleased: number;
        aiNetConsumed: number;
        totalNetConsumed: number;
      };
      liability: { activeSpendable: number };
    };
  };

  const machineRes = await machine(secret, "overview?days=30");
  expect(machineRes.status).toBe(200);
  const machineOverview = await machineRes.json();

  for (const overview of [humanOverview, machineOverview]) {
    const usdSubs = overview.subscriptions?.find(
      (s: { currency: string }) => s.currency.toLowerCase() === "usd",
    );
    expect(usdSubs?.contractedListMrrCents).toBeGreaterThanOrEqual(1900);

    const usdRev = overview.revenue?.byCurrency.find(
      (r: { currency: string }) => r.currency.toLowerCase() === "usd",
    );
    expect(usdRev?.netCents).toBeGreaterThanOrEqual(1900);

    expect(overview.credits).toBeDefined();
    const flow = overview.credits!.flow;
    expect(flow.directConsumed).toBeGreaterThanOrEqual(1);
    expect(flow.aiReserved).toBeGreaterThanOrEqual(2);
    expect(flow.aiReleased).toBeGreaterThanOrEqual(1);
    expect(flow.aiNetConsumed).toBe(flow.aiReserved - flow.aiReleased);
    expect(flow.aiNetConsumed).toBeGreaterThanOrEqual(1);
    expect(flow.totalNetConsumed).toBe(flow.directConsumed + flow.aiNetConsumed);
    expect(overview.credits!.liability.activeSpendable).toBeGreaterThanOrEqual(0);
  }
}, 60_000);

test("multi-filter reports, channel PII projection, CSV export, notifications, and per-key rate limiting", async () => {
  const owner = await operator();
  const customer = await register();

  const order = await checkout(customer);
  await provider(`complete/${order.sessionId}`, {});

  // Agent WITHOUT pii:read
  const { secret: redactedSecret } = await createKey(
    owner,
    ["orders", "users:read", "export"],
    "Redacted Agent",
  );
  const deniedFull = await machine(redactedSecret, "reports/orders?projection=full");
  expect(deniedFull.status).toBe(403);

  const redactedUsersRes = await machine(redactedSecret, "users");
  expect(redactedUsersRes.status).toBe(200);
  const redactedUsers = (await redactedUsersRes.json()) as {
    users: Array<{ email: string; name: string }>;
  };
  expect(redactedUsers.users.length).toBeGreaterThan(0);
  for (const user of redactedUsers.users) {
    expect(user.email).toBe("[redacted]");
    expect(user.name).toBe("[redacted]");
  }

  // Agent WITH pii:read, export, and notifications:write
  const { secret: fullSecret } = await createKey(
    owner,
    ["orders", "ledger", "pii:read", "export", "notifications:write"],
    "Full Agent",
  );
  const fullOrdersRes = await machine(
    fullSecret,
    "reports/orders?projection=full&status=paid&currency=usd",
  );
  expect(fullOrdersRes.status).toBe(200);
  const fullOrders = (await fullOrdersRes.json()) as {
    rows: Array<{ orderId: string; userEmail?: string | null }>;
  };
  const matchedOrder = fullOrders.rows.find((row) => row.orderId === order.orderId);
  expect(matchedOrder).toBeDefined();
  expect(matchedOrder?.userEmail).toMatch(/@example\.test$/);

  // CSV export
  const csvRes = await machine(fullSecret, "reports/ledger/export?format=csv");
  expect(csvRes.status).toBe(200);
  expect(csvRes.headers.get("content-type")).toContain("text/csv");
  const csvBody = await csvRes.text();
  expect(csvBody.length).toBeGreaterThan(0);

  // Send notification via agent -> 201 and target user receives it
  const notifTitle = `Control Plane Notice ${crypto.randomUUID().slice(0, 8)}`;
  const notifRes = await machine(fullSecret, "notifications", {
    method: "POST",
    headers: { "Idempotency-Key": `idem-notif-${crypto.randomUUID()}` },
    body: JSON.stringify({
      userId: customer.userId,
      type: "info",
      title: notifTitle,
      body: "Hello from admin control plane",
      reason: "test notification",
    }),
  });
  expect(notifRes.status).toBe(201);

  const customerNotifsRes = await api(customer, "notifications");
  expect(customerNotifsRes.status).toBe(200);
  const customerNotifs = (await customerNotifsRes.json()) as {
    notifications: Array<{ title: string }>;
  };
  expect(customerNotifs.notifications.some((n) => n.title === notifTitle)).toBe(true);

  // Dedicated key for per-key rate-limit check (11 requests with distinct CF-Connecting-IPs -> 429)
  const { secret: burstSecret } = await createKey(
    owner,
    ["notifications:write"],
    "Rate Limit Burst Key",
  );
  const statuses: number[] = [];
  for (let i = 0; i < 11; i++) {
    const res = await machine(burstSecret, "notifications", {
      method: "POST",
      headers: {
        "CF-Connecting-IP": `203.0.113.${i + 10}`,
      },
      body: JSON.stringify({
        userId: customer.userId,
        type: "info",
        title: `Burst ${i}`,
        reason: "rate limit check",
        dryRun: true,
      }),
    });
    statuses.push(res.status);
  }
  expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true);
  expect(statuses[10]).toBe(429);
}, 60_000);
