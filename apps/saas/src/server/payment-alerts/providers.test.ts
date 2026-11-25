import { createHmac } from "node:crypto";
import { expect, test, vi } from "vitest";
import { paymentAlertConfig, paymentAlertBody, deliverPaymentAlert } from "./providers";
import type { PaymentAlertRecord } from "../data/contracts";
const row: PaymentAlertRecord = {
  id: "pi:fixture",
  provider: "discord",
  target: "hash",
  productName: "Product @everyone <at>",
  amountCents: 900,
  currency: "usd",
  status: "processing",
  attempts: 1,
  availableAt: 0,
  leaseUntil: 1,
  lease: "lease",
  error: null,
  createdAt: 0,
};
const discord = paymentAlertConfig({
  PAYMENT_ALERT_PROVIDER: "discord",
  DISCORD_WEBHOOK_URL: "https://discord.com/api/webhooks/123/fixture",
})!;
const feishu = paymentAlertConfig({
  PAYMENT_ALERT_PROVIDER: "feishu",
  FEISHU_WEBHOOK_URL: "https://open.feishu.cn/open-apis/bot/v2/hook/fixture",
  FEISHU_WEBHOOK_SECRET: "test-secret",
})!;
test("alerts require explicit configuration and provider-owned HTTPS destinations", () => {
  expect(paymentAlertConfig({})).toBeNull();
  for (const url of [
    "http://discord.com/api/webhooks/123/fixture",
    "https://example.com/api/webhooks/123/fixture",
    "https://discord.com/api/webhooks/123/fixture?wait=false",
    "https://user:secret@discord.com/api/webhooks/123/fixture",
    "https://discord.com/api/webhooks/123/fixture#fragment",
  ])
    expect(() =>
      paymentAlertConfig({ PAYMENT_ALERT_PROVIDER: "discord", DISCORD_WEBHOOK_URL: url }),
    ).toThrow();
  expect(() => paymentAlertConfig({ PAYMENT_ALERT_PROVIDER: "discord" })).toThrow();
  expect(discord.target).toMatch(/^[a-f0-9]{64}$/);
  expect(discord.target).not.toBe(
    paymentAlertConfig({
      PAYMENT_ALERT_PROVIDER: "discord",
      DISCORD_WEBHOOK_URL: "https://discord.com/api/webhooks/456/fixture",
    })!.target,
  );
});
test("messages use integer money, suppress mentions and support Feishu signing", () => {
  const body = paymentAlertBody(discord, row) as {
    content: string;
    allowed_mentions: { parse: string[] };
  };
  expect(body.content).toContain("USD 9.00");
  expect(body.content).not.toContain("@everyone");
  expect(body.allowed_mentions.parse).toEqual([]);
  const signed = paymentAlertBody(feishu, row, 1700000000000) as {
    timestamp: string;
    sign: string;
  };
  expect(signed.timestamp).toBe("1700000000");
  expect(signed.sign).toBe(
    createHmac("sha256", "1700000000\ntest-secret").update("").digest("base64"),
  );
  expect(JSON.stringify(body)).not.toContain("fixture-secret");
  expect(() => paymentAlertBody(discord, { ...row, amountCents: 1.5 })).toThrow();
});
test("Discord confirms a saved message and Feishu validates the application code", async () => {
  const transport = vi.fn().mockResolvedValue(Response.json({ id: "123" }));
  await deliverPaymentAlert(discord, row, transport);
  expect(String(transport.mock.calls[0][0]).endsWith("?wait=true")).toBe(true);
  expect(transport.mock.calls[0][1]).toMatchObject({ redirect: "manual", method: "POST" });
  await deliverPaymentAlert(feishu, row, vi.fn().mockResolvedValue(Response.json({ code: 0 })));
  await expect(
    deliverPaymentAlert(
      feishu,
      row,
      vi.fn().mockResolvedValue(Response.json({ code: 19024, msg: "private" })),
    ),
  ).rejects.toMatchObject({ reason: "rejected", retryable: false });
});
test("only definite throttling retries; uncertain delivery and provider bodies remain private", async () => {
  for (const [status, reason, retryable] of [
    [429, "rate_limited", true],
    [401, "rejected", false],
    [302, "rejected", false],
    [500, "ambiguous", false],
  ] as const)
    await expect(
      deliverPaymentAlert(
        discord,
        row,
        vi.fn().mockResolvedValue(new Response("private", { status })),
      ),
    ).rejects.toMatchObject({ reason, retryable });
  await expect(
    deliverPaymentAlert(discord, row, vi.fn().mockRejectedValue(new Error("secret URL"))),
  ).rejects.toMatchObject({ message: "ambiguous", retryable: false });
  await expect(
    deliverPaymentAlert(discord, row, vi.fn().mockResolvedValue(Response.json({ id: "x" }))),
  ).rejects.toMatchObject({ reason: "ambiguous" });
  await expect(
    deliverPaymentAlert(feishu, row, vi.fn().mockResolvedValue(Response.json({ code: 11232 }))),
  ).rejects.toMatchObject({ reason: "rate_limited", retryable: true });
  await expect(
    deliverPaymentAlert(discord, row, vi.fn().mockResolvedValue(new Response("x".repeat(16385)))),
  ).rejects.toMatchObject({ reason: "ambiguous" });
});

test("stalled and late provider responses remain bounded and are cancelled", async () => {
  const cancel = vi.fn();
  const response = new Response(new ReadableStream({ pull: () => new Promise(() => {}), cancel }));
  await expect(
    deliverPaymentAlert(discord, row, vi.fn().mockResolvedValue(response), 5),
  ).rejects.toMatchObject({ reason: "ambiguous", retryable: false });
  expect(cancel).toHaveBeenCalledOnce();
  await expect(
    deliverPaymentAlert(discord, row, vi.fn().mockReturnValue(new Promise(() => {})), 5),
  ).rejects.toMatchObject({ reason: "ambiguous" });
});
