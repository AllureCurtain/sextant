import { expect, test, vi } from "vitest";
import type { PaymentAlertRecord, PaymentAlertStore } from "../data/contracts";
import { processPaymentAlert } from "./processor";
import { paymentAlertConfig } from "./providers";

const config = paymentAlertConfig({
  PAYMENT_ALERT_PROVIDER: "discord",
  DISCORD_WEBHOOK_URL: "https://discord.com/api/webhooks/123/fixture",
})!;
const row: PaymentAlertRecord = {
  ...config,
  id: "pi_fixture",
  productName: "Credits",
  amountCents: 900,
  currency: "usd",
  status: "processing",
  attempts: 1,
  availableAt: 0,
  leaseUntil: 120000,
  lease: "lease",
  error: null,
  createdAt: 0,
};
function fixture(claimed: PaymentAlertRecord | undefined = row) {
  const store = {
    claim: vi.fn().mockResolvedValue(claimed),
    settle: vi.fn().mockResolvedValue(undefined),
    find: vi.fn(),
    due: vi.fn(),
    failures: vi.fn(),
    retry: vi.fn(),
  } satisfies PaymentAlertStore;
  const transport = vi.fn().mockResolvedValue(Response.json({ id: "123" }));
  return { store, transport };
}

test("an unclaimed or mismatched alert cannot send", async () => {
  const { store, transport } = fixture();
  store.claim.mockResolvedValueOnce(undefined);
  await processPaymentAlert(store, row.id, () => config, transport);
  expect(transport).not.toHaveBeenCalled();
  expect(store.settle).not.toHaveBeenCalled();
  for (const target of [null, { ...config, target: "another" }]) {
    await processPaymentAlert(store, row.id, () => target, transport);
    expect(store.settle).toHaveBeenLastCalledWith(
      row.id,
      expect.any(String),
      "failed",
      "configuration",
    );
  }
  expect(transport).not.toHaveBeenCalled();
});

test("definite throttles retry but transport uncertainty stops", async () => {
  const { store, transport } = fixture();
  transport.mockResolvedValueOnce(new Response("{}", { status: 429 }));
  await processPaymentAlert(store, row.id, () => config, transport);
  expect(store.settle).toHaveBeenLastCalledWith(
    row.id,
    expect.any(String),
    "retry",
    "rate_limited",
  );
  transport.mockRejectedValueOnce(new Error("private provider failure"));
  await processPaymentAlert(store, row.id, () => config, transport);
  expect(store.settle).toHaveBeenLastCalledWith(row.id, expect.any(String), "failed", "ambiguous");
});

test("a database failure after confirmed delivery preserves the lease for reconciliation", async () => {
  const { store, transport } = fixture();
  store.settle.mockRejectedValueOnce(new Error("database unavailable"));
  await expect(processPaymentAlert(store, row.id, () => config, transport)).rejects.toThrow(
    "database unavailable",
  );
  expect(transport).toHaveBeenCalledOnce();
  expect(store.settle).toHaveBeenCalledExactlyOnceWith(row.id, expect.any(String), "sent", null);
});
