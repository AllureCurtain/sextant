import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import {
  api,
  balance,
  checkout,
  entries,
  origin,
  provider,
  register,
  sql,
  type Account,
} from "./helpers";

async function operator() {
  const account = await register();
  await sql(`UPDATE "user" SET role='admin' WHERE id='${account.userId}'`);
  return account;
}

async function createAdminKey(owner: Account, scopes: string[]) {
  const response = await api(owner, "admin/keys", "POST", { name: "Agent", days: 1, scopes });
  expect(response.status).toBe(201);
  return response.json() as Promise<{ id: string; secret: string }>;
}

async function createRedemptionCode(
  owner: Account,
  body: {
    name: string;
    credits: number;
    maxTotalClaims: number;
    maxPerUser: number;
    lotTtlDays?: number | null;
    expiresInDays?: number | null;
  },
) {
  const response = await api(owner, "admin/redemption-codes", "POST", body);
  expect(response.status).toBe(201);
  return response.json() as Promise<{
    code: string;
    record: {
      id: string;
      name: string;
      credits: number;
      maxTotalClaims: number;
      maxPerUser: number;
      claimedCount: number;
      lotTtlDays: number | null;
      expiresAt: number | null;
      revokedAt: number | null;
      createdBy: string | null;
      createdAt: number;
    };
  }>;
}

async function terminalTask(account: Account, id: string) {
  for (let i = 0; i < 40; i++) {
    const response = await api(account, `ai/tasks/${id}`);
    if (response.status === 429) {
      await new Promise((r) => setTimeout(r, 200));
      continue;
    }
    const task = await response.json();
    if (task.status === "succeeded" || task.status === "failed") return task;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Generation task did not settle");
}

async function runMaintenance() {
  const response = await fetch(
    `${origin}/cdn-cgi/handler/scheduled?cron=${encodeURIComponent("*/5 * * * *")}`,
  );
  expect(response.status).toBe(200);
}

test("multi-lot FIFO allocation, equal-expiry tie-breaking, idempotent debit replay and atomic overdraft rejection", async () => {
  const account = await register();
  // Trigger entitlement + 10 perpetual signup credits (lot:signup:<uid>).
  expect((await balance(account)).credits).toBe(10);

  const now = Date.now();
  const earlyExpiry = now + 3_600_000;
  const laterExpiry = now + 7_200_000;

  // Insert two equal-expiry lots to verify tie-breaking by created_at ASC, id ASC,
  // plus one later-expiring lot alongside the 10 perpetual signup credits.
  // Lot A1: 3 credits (earlyExpiry, created_at = now + 1, id = lot:a1)
  // Lot A2: 2 credits (earlyExpiry, created_at = now + 2, id = lot:a2)
  // Lot B:  10 credits (laterExpiry, created_at = now + 3, id = lot:b)
  // Lot C:  10 credits (perpetual signup lot)
  await sql(
    `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,expires_at,created_at) VALUES
     ('a1-${account.userId}','${account.userId}',3,'grant','sk-a1-${account.userId}',${earlyExpiry},${now + 1}),
     ('a2-${account.userId}','${account.userId}',2,'grant','sk-a2-${account.userId}',${earlyExpiry},${now + 2}),
     ('b1-${account.userId}','${account.userId}',10,'grant','sk-b1-${account.userId}',${laterExpiry},${now + 3})`,
  );

  // Verify GET /api/credits/lots returns active lots in exact FIFO order and accurate total.
  const lotsRes = await api(account, "credits/lots");
  expect(lotsRes.status).toBe(200);
  const lotsBody = await lotsRes.json();
  expect(lotsBody.credits).toBe(25);
  expect(lotsBody.creditDebt).toBe(0);
  expect(lotsBody.lots.map((l: { id: string }) => l.id)).toEqual([
    `lot:a1-${account.userId}`,
    `lot:a2-${account.userId}`,
    `lot:b1-${account.userId}`,
    `lot:signup:${account.userId}`,
  ]);

  // Atomically consume 18 credits in one ledger entry: should drain A1 (-3), A2 (-2), B1 (-10), and 3 from signup (-3).
  const debitId = `fifo-18-${account.userId}`;
  await sql(
    `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,action,created_at) VALUES ('${debitId}','${account.userId}',-18,'consume','${debitId}','multi-lot-test',${now + 10})`,
  );
  const allocs = await sql(
    `SELECT grant_id, amount FROM credit_allocation WHERE ledger_id='${debitId}' ORDER BY grant_id`,
  );
  expect(allocs).toEqual(
    expect.arrayContaining([
      { grant_id: `lot:a1-${account.userId}`, amount: -3 },
      { grant_id: `lot:a2-${account.userId}`, amount: -2 },
      { grant_id: `lot:b1-${account.userId}`, amount: -10 },
      { grant_id: `lot:signup:${account.userId}`, amount: -3 },
    ]),
  );
  expect(allocs).toHaveLength(4);
  expect(allocs.reduce((sum, row) => sum + Number(row.amount), 0)).toBe(-18);

  const remainingLots = await sql(
    `SELECT id, remaining_amount FROM credit_grant WHERE user_id='${account.userId}' ORDER BY id`,
  );
  expect(Object.fromEntries(remainingLots.map((r) => [r.id, Number(r.remaining_amount)]))).toEqual({
    [`lot:a1-${account.userId}`]: 0,
    [`lot:a2-${account.userId}`]: 0,
    [`lot:b1-${account.userId}`]: 0,
    [`lot:signup:${account.userId}`]: 7,
  });

  // Verify HTTP POST /api/credits/consume with Idempotency-Key deducts once and replays idempotently.
  const consumeKey = crypto.randomUUID();
  const firstConsume = await api(account, "credits/consume", "POST", undefined, {
    "Idempotency-Key": consumeKey,
  });
  expect(firstConsume.status).toBe(200);
  expect(await firstConsume.json()).toEqual({ ok: true, credits: 6 });

  const replayConsume = await api(account, "credits/consume", "POST", undefined, {
    "Idempotency-Key": consumeKey,
  });
  expect(replayConsume.status).toBe(200);
  expect(await replayConsume.json()).toEqual({ ok: true, credits: 6 });

  const consumeAllocs = await sql(
    `SELECT grant_id, amount FROM credit_allocation WHERE ledger_id='consume:${account.userId}:${consumeKey}'`,
  );
  expect(consumeAllocs).toEqual([{ grant_id: `lot:signup:${account.userId}`, amount: -1 }]);

  // Attempt an overdraft debit of -50 (exceeds 6 remaining): must be rejected with zero partial deductions.
  const overdraftId = `overdraft-50-${account.userId}`;
  await sql(
    `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,action,created_at) VALUES ('${overdraftId}','${account.userId}',-50,'consume','${overdraftId}','overdraft-test',${now + 20})`,
  );
  expect(await sql(`SELECT id FROM credit_ledger WHERE id='${overdraftId}'`)).toHaveLength(0);
  expect(
    await sql(`SELECT id FROM credit_allocation WHERE ledger_id='${overdraftId}'`),
  ).toHaveLength(0);
  expect((await balance(account)).credits).toBe(6);

  // Drain the remaining 6 credits and verify HTTP POST /api/credits/consume returns 402 with zero new allocations.
  await sql(
    `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,action,created_at) VALUES ('drain-6-${account.userId}','${account.userId}',-6,'consume','drain-6-${account.userId}','drain',${now + 30})`,
  );
  const allocCountBefore = (
    await sql(`SELECT id FROM credit_allocation WHERE user_id='${account.userId}'`)
  ).length;
  const overdraftHttp = await api(account, "credits/consume", "POST", undefined, {
    "Idempotency-Key": crypto.randomUUID(),
  });
  expect(overdraftHttp.status).toBe(402);
  expect((await balance(account)).credits).toBe(0);
  expect(
    (await sql(`SELECT id FROM credit_allocation WHERE user_id='${account.userId}'`)).length,
  ).toBe(allocCountBefore);
}, 60_000);

test("expiration materialization, spend guard, and AI task release on unexpired vs expired lots", async () => {
  const owner = await operator();
  const account = await register();
  expect((await balance(account)).credits).toBe(10);

  // Grant a short-lived lot via redemption code (lotTtlDays: 1, 5 credits) and force it expired.
  const { code } = await createRedemptionCode(owner, {
    name: "Short TTL",
    credits: 5,
    maxTotalClaims: 1,
    maxPerUser: 1,
    lotTtlDays: 1,
  });
  const redeemRes = await api(
    account,
    "credits/redeem",
    "POST",
    { code },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(redeemRes.status).toBe(201);
  const { receipt } = await redeemRes.json();
  expect((await balance(account)).credits).toBe(15);

  // Force the redeemed lot to be expired (expires_at = 1).
  await sql(`UPDATE credit_grant SET expires_at=1 WHERE id='${receipt.grantId}'`);

  // GET /api/credits/lots materializes the expiration and excludes the expired lot.
  const lotsRes = await api(account, "credits/lots");
  expect(lotsRes.status).toBe(200);
  const lotsBody = await lotsRes.json();
  expect(lotsBody.credits).toBe(10);
  expect(lotsBody.lots.some((l: { id: string }) => l.id === receipt.grantId)).toBe(false);

  const [expiredLot] = await sql(
    `SELECT remaining_amount, expired_amount FROM credit_grant WHERE id='${receipt.grantId}'`,
  );
  expect(Number(expiredLot.remaining_amount)).toBe(0);
  expect(Number(expiredLot.expired_amount)).toBe(5);

  const expireLedger = await sql(
    `SELECT amount, kind FROM credit_ledger WHERE user_id='${account.userId}' AND kind='expire'`,
  );
  expect(expireLedger).toHaveLength(1);
  expect(Number(expireLedger[0].amount)).toBe(-5);

  // Spend guard: attempting to consume 11 credits (10 perpetual + 5 expired) must be rejected.
  const overSpendId = `expired-spend-${account.userId}`;
  await sql(
    `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,action,created_at) VALUES ('${overSpendId}','${account.userId}',-11,'consume','${overSpendId}','expired-guard',${Date.now()})`,
  );
  expect(await sql(`SELECT id FROM credit_ledger WHERE id='${overSpendId}'`)).toHaveLength(0);

  // Case A (unexpired AI release): grant 1 credit expiring in 60s, reserve via FAIL_FIXTURE, verify restored.
  const liveGrantLedgerId = `ai-live-${account.userId}`;
  const liveGrantId = `lot:${liveGrantLedgerId}`;
  await sql(
    `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,expires_at,created_at) VALUES ('${liveGrantLedgerId}','${account.userId}',1,'grant','${liveGrantLedgerId}',${Date.now() + 60_000},${Date.now()})`,
  );
  const failTaskRes = await api(
    account,
    "ai/tasks",
    "POST",
    { kind: "summarize", text: "FAIL_FIXTURE" },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(failTaskRes.status).toBe(202);
  const failTask = await terminalTask(account, (await failTaskRes.json()).id);
  expect(failTask.status).toBe("failed");

  const [restoredLot] = await sql(
    `SELECT remaining_amount, expired_amount FROM credit_grant WHERE id='${liveGrantId}'`,
  );
  expect(Number(restoredLot.remaining_amount)).toBe(1);
  expect(Number(restoredLot.expired_amount)).toBe(0);

  const releaseAlloc = await sql(
    `SELECT grant_id, amount FROM credit_allocation WHERE ledger_id='settle:${failTask.id}'`,
  );
  expect(releaseAlloc).toEqual([{ grant_id: liveGrantId, amount: 1 }]);
  expect((await balance(account)).credits).toBe(11);

  // Case B (expired during reservation): insert an unpublished expired generation_task reserving from liveGrantId,
  // expire liveGrantId BEFORE maintenance settles the task as failed -> expired credit must NOT be resurrected!
  const taskId = crypto.randomUUID();
  const now = Date.now();
  const input = JSON.stringify({ kind: "summarize", text: "Expired lot fixture" });
  await sql(
    `INSERT INTO generation_task (id,user_id,request_key,input_hash,kind,model,input,status,cost,attempts,created_at,updated_at,expires_at,lease_until)
     VALUES ('${taskId}','${account.userId}','${crypto.randomUUID()}','fixture','summarize','@cf/meta/llama-3.3-70b-instruct-fp8-fast','${input}','queued',1,0,${now},${now},${now - 1},0)`,
  );
  const reserveAlloc = await sql(
    `SELECT grant_id, amount FROM credit_allocation WHERE ledger_id='reserve:${taskId}'`,
  );
  expect(reserveAlloc).toEqual([{ grant_id: liveGrantId, amount: -1 }]);

  // Expire the reserved lot before maintenance fails the expired task.
  await sql(`UPDATE credit_grant SET expires_at=1 WHERE id='${liveGrantId}'`);
  await runMaintenance();
  const settled = await terminalTask(account, taskId);
  expect(settled.status).toBe("failed");

  const [deadLot] = await sql(
    `SELECT remaining_amount, expired_amount FROM credit_grant WHERE id='${liveGrantId}'`,
  );
  expect(Number(deadLot.remaining_amount)).toBe(0);
  expect(Number(deadLot.expired_amount)).toBe(1);
  // Only the 10 perpetual signup credits remain active.
  expect((await balance(account)).credits).toBe(10);
}, 60_000);

test("payment origin preservation, payment-first refund clawback, debt shortfall and debt paydown", async () => {
  const owner = await operator();
  const customer = await register();

  // Complete a checkout for credit-pack (100 credits, 900 cents).
  const order = await checkout(customer, "credit-pack");
  const payment = await provider(`complete/${order.sessionId}`, {});

  const [settledRow] = await sql(
    `SELECT id FROM settled_payment WHERE order_id='${order.orderId}'`,
  );
  expect(settledRow?.id).toBeTruthy();

  const [paymentLot] = await sql(
    `SELECT id, order_id, payment_id, initial_amount, remaining_amount FROM credit_grant WHERE payment_id='${settledRow.id}'`,
  );
  expect(paymentLot).toMatchObject({
    order_id: order.orderId,
    payment_id: settledRow.id,
    initial_amount: 100,
    remaining_amount: 100,
  });

  // Also grant an earlier-expiring redemption lot (20 credits, 1-day TTL) to prove refund claws back payment lot FIRST.
  const { code } = await createRedemptionCode(owner, {
    name: "Earlier Promo",
    credits: 20,
    maxTotalClaims: 1,
    maxPerUser: 1,
    lotTtlDays: 1,
  });
  const redeemRes = await api(
    customer,
    "credits/redeem",
    "POST",
    { code },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(redeemRes.status).toBe(201);
  const { receipt: promoReceipt } = await redeemRes.json();
  // Customer now has: 20 (promo, expires in 1d) + 100 (payment, perpetual) + 10 (signup, perpetual) = 130 credits.
  expect((await balance(customer)).credits).toBe(130);

  // Trigger a 50% partial refund (450 cents -> 50 credits reversed).
  const partialRefund = await provider(`refund/${payment.chargeId}`, { amount: 450 });
  expect(partialRefund.status).toBe(200);

  // Refund must claw back 50 credits from the payment's own lot FIRST, leaving promo lot untouched at 20!
  const [paymentAfterPartial] = await sql(
    `SELECT remaining_amount FROM credit_grant WHERE id='${paymentLot.id}'`,
  );
  const [promoAfterPartial] = await sql(
    `SELECT remaining_amount FROM credit_grant WHERE id='${promoReceipt.grantId}'`,
  );
  expect(Number(paymentAfterPartial.remaining_amount)).toBe(50);
  expect(Number(promoAfterPartial.remaining_amount)).toBe(20);
  expect(await balance(customer)).toMatchObject({ credits: 80, creditDebt: 0 });

  // Spend 75 credits (drains promo 20 + signup 10 + 45 of payment lot -> only 5 left across all lots).
  await sql(
    `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,action,created_at) VALUES ('spend-75-${customer.userId}','${customer.userId}',-75,'consume','spend-75-${customer.userId}','heavy-use',${Date.now()})`,
  );
  expect(await balance(customer)).toMatchObject({ credits: 5, creditDebt: 0 });

  // Trigger full refund (remaining 450 cents -> 50 credits reversed, but only 5 remain -> 45 enters credit_debt).
  const fullRefund = await provider(`refund/${payment.chargeId}`, { amount: 900 });
  expect(fullRefund.status).toBe(200);
  expect(await balance(customer)).toMatchObject({ credits: 0, creditDebt: 45 });

  // Subsequent checkout grant (100 credits) pays down 45 debt first, leaving 55 spendable remaining_amount and 0 debt.
  const nextOrder = await checkout(customer, "credit-pack");
  await provider(`complete/${nextOrder.sessionId}`, {});
  expect(await balance(customer)).toMatchObject({ credits: 55, creditDebt: 0 });

  const [nextLot] = await sql(
    `SELECT initial_amount, remaining_amount FROM credit_grant WHERE order_id='${nextOrder.orderId}'`,
  );
  expect(Number(nextLot.initial_amount)).toBe(100);
  expect(Number(nextLot.remaining_amount)).toBe(55);
}, 60_000);

test("bounded human-issued redemption codes, idempotency, limits, revocation/expiry, and secret exclusion", async () => {
  const owner = await operator();
  const user1 = await register();
  const user2 = await register();
  const user3 = await register();
  const agentKey = await createAdminKey(owner, ["orders", "ledger"]);

  const createPayload = {
    name: "Beta Voucher",
    credits: 25,
    maxTotalClaims: 2,
    maxPerUser: 1,
    lotTtlDays: 30,
    expiresInDays: 7,
  };

  // Non-admin user cannot access admin redemption endpoints.
  expect((await api(user1, "admin/redemption-codes", "POST", createPayload)).status).toBe(403);
  expect((await api(user1, "admin/redemption-codes", "GET")).status).toBe(403);
  expect(
    (await api(user1, "admin/redemption-codes/revoke", "POST", { id: crypto.randomUUID() })).status,
  ).toBe(403);

  // Agent API key (Bearer sk_admin_...) cannot access human-only redemption endpoints.
  const agentHeaders = {
    Authorization: `Bearer ${agentKey.secret}`,
    "Content-Type": "application/json",
    Origin: origin,
  };
  expect(
    (
      await fetch(`${origin}/api/admin/redemption-codes`, {
        method: "POST",
        headers: agentHeaders,
        body: JSON.stringify(createPayload),
      })
    ).status,
  ).toBe(403);
  expect(
    (await fetch(`${origin}/api/admin/redemption-codes`, { method: "GET", headers: agentHeaders }))
      .status,
  ).toBe(403);
  expect(
    (
      await fetch(`${origin}/api/admin/redemption-codes/revoke`, {
        method: "POST",
        headers: agentHeaders,
        body: JSON.stringify({ id: crypto.randomUUID() }),
      })
    ).status,
  ).toBe(403);

  // Cross-origin POST is rejected with 403.
  expect(
    (
      await api(owner, "admin/redemption-codes", "POST", createPayload, {
        Origin: "https://evil.example",
      })
    ).status,
  ).toBe(403);

  // Human admin creates bounded redemption code.
  const { code, record } = await createRedemptionCode(owner, createPayload);
  expect(code).toMatch(/^SXT-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  expect(record).toMatchObject({
    name: "Beta Voucher",
    credits: 25,
    maxTotalClaims: 2,
    maxPerUser: 1,
    claimedCount: 0,
    lotTtlDays: 30,
  });

  const normalized = code.replace(/[\s-]+/g, "").toUpperCase();
  const codeHash = createHash("sha256").update(normalized).digest("hex");

  // GET /api/admin/redemption-codes returns metadata without code or codeHash.
  const adminListText = await (await api(owner, "admin/redemption-codes")).text();
  expect(adminListText).not.toContain(code);
  expect(adminListText).not.toContain(codeHash);

  // User 1 redeems with lowercase + extra spaces and Idempotency-Key r1 -> 201.
  const r1 = crypto.randomUUID();
  const messyCode = `  ${code.toLowerCase().replaceAll("-", "  -  ")}  `;
  const u1First = await api(
    user1,
    "credits/redeem",
    "POST",
    { code: messyCode },
    { "Idempotency-Key": r1 },
  );
  expect(u1First.status).toBe(201);
  const u1FirstBody = await u1First.json();
  expect(u1FirstBody).toMatchObject({
    ok: true,
    replayed: false,
    credits: 35,
    receipt: { codeId: record.id, codeName: "Beta Voucher", credits: 25 },
  });

  // GET /api/credits/redemptions lists receipt without raw code or hash.
  const u1HistoryText = await (await api(user1, "credits/redemptions")).text();
  expect(u1HistoryText).not.toContain(code);
  expect(u1HistoryText).not.toContain(codeHash);
  const u1History = JSON.parse(u1HistoryText);
  expect(u1History.redemptions).toHaveLength(1);
  expect(u1History.redemptions[0].id).toBe(u1FirstBody.receipt.id);

  // User 1 replays r1 -> 200, replayed: true, identical receipt, zero double credit.
  const u1Replay = await api(user1, "credits/redeem", "POST", { code }, { "Idempotency-Key": r1 });
  expect(u1Replay.status).toBe(200);
  const u1ReplayBody = await u1Replay.json();
  expect(u1ReplayBody).toMatchObject({
    ok: true,
    replayed: true,
    credits: 35,
    receipt: { id: u1FirstBody.receipt.id },
  });

  // User 1 retries with a new Idempotency-Key r2 -> 400 (exceeds maxPerUser: 1).
  const u1Second = await api(
    user1,
    "credits/redeem",
    "POST",
    { code },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(u1Second.status).toBe(400);
  expect((await balance(user1)).credits).toBe(35);

  // User 2 redeems -> 201 (reaches maxTotalClaims: 2).
  const u2Redeem = await api(
    user2,
    "credits/redeem",
    "POST",
    { code },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(u2Redeem.status).toBe(201);
  expect((await balance(user2)).credits).toBe(35);

  // User 3 tries to redeem -> 400 (exceeds maxTotalClaims: 2), zero balance change.
  const u3Redeem = await api(
    user3,
    "credits/redeem",
    "POST",
    { code },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(u3Redeem.status).toBe(400);
  expect((await balance(user3)).credits).toBe(10);

  // Revoked code is rejected with 400.
  const { code: revocableCode, record: revocableRecord } = await createRedemptionCode(owner, {
    name: "Revocable",
    credits: 10,
    maxTotalClaims: 5,
    maxPerUser: 1,
  });
  const revokeRes = await api(owner, "admin/redemption-codes/revoke", "POST", {
    id: revocableRecord.id,
  });
  expect(revokeRes.status).toBe(200);
  expect(await revokeRes.json()).toEqual({ ok: true, revoked: true });
  expect(
    (
      await api(
        user3,
        "credits/redeem",
        "POST",
        { code: revocableCode },
        { "Idempotency-Key": crypto.randomUUID() },
      )
    ).status,
  ).toBe(400);

  // Expired code is rejected with 400.
  const { code: expirableCode, record: expirableRecord } = await createRedemptionCode(owner, {
    name: "Expirable",
    credits: 10,
    maxTotalClaims: 5,
    maxPerUser: 1,
    expiresInDays: 1,
  });
  await sql(`UPDATE credit_redemption_code SET expires_at=1 WHERE id='${expirableRecord.id}'`);
  expect(
    (
      await api(
        user3,
        "credits/redeem",
        "POST",
        { code: expirableCode },
        { "Idempotency-Key": crypto.randomUUID() },
      )
    ).status,
  ).toBe(400);
  expect((await balance(user3)).credits).toBe(10);

  // Secret exclusion check across audit, ledger, admin codes, and user redemptions.
  const [auditText, ledgerText, codesText, userRedemptionsText] = await Promise.all([
    api(owner, "admin/reports/audit").then((r) => r.text()),
    api(owner, "admin/reports/ledger").then((r) => r.text()),
    api(owner, "admin/redemption-codes").then((r) => r.text()),
    api(user1, "credits/redemptions").then((r) => r.text()),
  ]);
  for (const payload of [auditText, ledgerText, codesText, userRedemptionsText]) {
    expect(payload).not.toContain(code);
    expect(payload).not.toContain(codeHash);
    expect(payload).not.toContain(revocableCode);
    expect(payload).not.toContain(expirableCode);
  }
  expect((await entries(user1)).entries.length).toBeGreaterThan(0);
});
