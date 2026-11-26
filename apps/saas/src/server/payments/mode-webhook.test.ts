import { beforeEach, expect, test, vi } from "vitest";
import { createHmac } from "node:crypto";
const fixture = vi.hoisted(() => ({
  env: {
    APP_ENV: "production",
    STRIPE_MODE: "test",
    STRIPE_SECRET_KEY: "sk_test_fixture",
    STRIPE_WEBHOOK_SECRET: "whsec_mode_fixture",
    PUBLIC_SITE_URL: "https://app.example.test",
  },
}));
vi.mock("../env", () => ({ getEnv: () => fixture.env }));
import { stripeProvider } from "./stripe";
import { WebhookVerificationError } from "./types";
function signed(
  livemode: boolean,
  embeddedMode = livemode,
  secret = fixture.env.STRIPE_WEBHOOK_SECRET,
) {
  const timestamp = Math.floor(Date.now() / 1000);
  const payload = JSON.stringify({
    id: "evt_fixture",
    type: "unhandled.fixture",
    created: timestamp,
    livemode,
    data: { object: { id: "obj_fixture", livemode: embeddedMode } },
  });
  const signature = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  return new Request("https://app.example.test/api/webhooks/stripe", {
    method: "POST",
    body: payload,
    headers: { "stripe-signature": `t=${timestamp},v1=${signature}` },
  });
}
beforeEach(() => {
  fixture.env.STRIPE_MODE = "test";
  fixture.env.STRIPE_SECRET_KEY = "sk_test_fixture";
});
test.each(["test", "live"])(
  "valid signatures also require %s event and object modes",
  async (mode) => {
    fixture.env.STRIPE_MODE = mode;
    fixture.env.STRIPE_SECRET_KEY = `sk_${mode}_fixture`;
    const live = mode === "live";
    await expect(stripeProvider.handleWebhook(signed(live))).resolves.toMatchObject({
      action: "ignore",
    });
    await expect(stripeProvider.handleWebhook(signed(!live))).rejects.toBeInstanceOf(
      WebhookVerificationError,
    );
    await expect(stripeProvider.handleWebhook(signed(live, !live))).rejects.toBeInstanceOf(
      WebhookVerificationError,
    );
    await expect(
      stripeProvider.handleWebhook(signed(live, live, "wrong_secret")),
    ).rejects.toBeInstanceOf(WebhookVerificationError);
  },
);
