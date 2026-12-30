import type * as SiteConfigModule from "@sextant/site-config";
import { beforeEach, expect, test, vi } from "vitest";
import { Hono } from "hono";

import type { BillingEnvironment } from "./config";

const state = vi.hoisted(() => {
  const env: BillingEnvironment & Record<string, string | undefined> = {
    PUBLIC_SITE_URL: "https://app.example.test",
  };
  const createdOrders: Record<string, unknown>[] = [];
  const providerCalls: { name: string; params: Record<string, unknown> }[] = [];
  const webhookCalls: string[] = [];
  return {
    env,
    createdOrders,
    providerCalls,
    webhookCalls,
    store: {
      orders: {
        create: vi.fn(async (input: Record<string, unknown>) => {
          const row = {
            ...input,
            status: "creating",
            customerId: null,
            checkoutSessionId: null,
            checkoutUrl: null,
          };
          createdOrders.push(row);
          return row;
        }),
        attachCustomer: vi.fn(async () => {}),
        markCheckout: vi.fn(async () => {}),
      },
      billing: {
        eventSeen: vi.fn(async () => false),
        applyEvent: vi.fn(async () => ({ grantApplied: false, order: null })),
      },
      users: {
        find: vi.fn(async () => null),
      },
    },
  };
});

vi.mock("cloudflare:workers", () => ({ waitUntil: () => {} }));
vi.mock("../env", () => ({ getEnv: () => state.env }));
vi.mock("../data", () => ({ getStore: () => state.store }));
vi.mock("../entitlements", () => ({
  getOrCreateEntitlement: vi.fn(async () => ({
    plan: "free",
    status: "free",
    credits: 10,
    creditDebt: 0,
    stripeCustomerId: null,
  })),
  consumeCredits: vi.fn(),
}));
vi.mock("./reconcile", () => ({
  reconcilePaymentEvent: vi.fn(async () => ({ grantApplied: false, order: null })),
}));
vi.mock("../../config/commerce", async () => {
  const { defineCommerce } = await import("../../config/commerce-schema");
  return {
    commerce: defineCommerce({
      signupCredits: 10,
      plans: {
        free: { name: "Free", apiKeys: 2, storageBytes: 104857600, storageFiles: 100 },
        pro: { name: "Pro", apiKeys: 10, storageBytes: 1073741824, storageFiles: 1000 },
      },
      products: [
        {
          code: "pro",
          name: "Pro",
          description: "Monthly subscription",
          amountCents: 1900,
          currency: "usd",
          mode: "subscription",
          credits: 1000,
          planId: "pro",
          interval: "month",
          priceEnv: "STRIPE_PRICE_ID",
          active: true,
          highlighted: true,
        },
        {
          code: "credit-pack",
          name: "Credit pack",
          description: "Top up without a subscription",
          amountCents: 900,
          cnyAmountCents: 2900,
          currency: "usd",
          mode: "payment",
          credits: 100,
          planId: null,
          interval: null,
          priceEnv: "STRIPE_CREDIT_PACK_PRICE_ID",
          active: true,
          highlighted: false,
        },
      ],
    }),
  };
});
vi.mock("@sextant/site-config", async (original) => ({
  ...(await original<typeof SiteConfigModule>()),
  capabilities: (
    await import("../../../../../packages/site-config/src/capability-schema")
  ).presetCapabilities("full"),
}));
vi.mock("./index", async () => {
  const makeProvider = (name: string) => ({
    name,
    createCustomer: vi.fn(async ({ userId }: { userId: string }) => ({
      customerId: name === "stripe" ? `cus_${userId}` : `${name}_pending_${userId}`,
    })),
    createCheckout: vi.fn(async (params: Record<string, unknown>) => {
      state.providerCalls.push({ name, params });
      if (name === "wechat") {
        return {
          url: `weixin://wxpay/bizpayurl?pr=${String(params.orderId).slice(0, 12)}`,
          sessionId: String(params.orderId),
          checkoutMode: "qrcode" as const,
        };
      }
      if (name === "alipay") {
        return {
          url: `https://alipay.example.test/gateway?order=${String(params.orderId)}`,
          sessionId: String(params.orderId),
          checkoutMode: "redirect" as const,
        };
      }
      return {
        url: `https://stripe.example.test/c/pay/${String(params.orderId)}`,
        sessionId: `cs_${String(params.orderId)}`,
      };
    }),
    inspectCheckout: vi.fn(async () => null),
    createPortal: vi.fn(async () => ({ url: "https://billing.example.test/session" })),
    handleWebhook: vi.fn(async () => {
      state.webhookCalls.push(name);
      return {
        id: `evt_${name}_${crypto.randomUUID()}`,
        type: `${name}.ignored`,
        created: Math.floor(Date.now() / 1000),
        action: "ignore" as const,
      };
    }),
  });
  const registry: Record<string, ReturnType<typeof makeProvider>> = {
    stripe: makeProvider("stripe"),
    creem: makeProvider("creem"),
    alipay: makeProvider("alipay"),
    wechat: makeProvider("wechat"),
  };
  return {
    WebhookVerificationError: class WebhookVerificationError extends Error {},
    getProvider: (name?: string) => registry[name ?? "stripe"],
  };
});

import {
  billingConfigured,
  billingMode,
  configuredPaymentProviders,
  enabledPaymentProviders,
} from "./config";
import { catalogChannels, catalogCnyPrices, catalogProviderPrices } from "./catalog";
import { CheckoutConflict, createOrderCheckout } from "./orders";
import { registerBillingRoutes } from "../routes/billing";
import type { AppBindings } from "../http-context";

const MULTI_ENV: Record<string, string> = {
  APP_ENV: "test",
  PUBLIC_SITE_URL: "https://app.example.test",
  PAYMENT_PROVIDERS: "stripe,alipay,wechat",
  STRIPE_MODE: "test",
  STRIPE_SECRET_KEY: "sk_test_multi",
  STRIPE_WEBHOOK_SECRET: "whsec_multi",
  STRIPE_PRICE_ID: "price_pro_monthly",
  STRIPE_CREDIT_PACK_PRICE_ID: "price_pack_usd",
  ALIPAY_MODE: "test",
  ALIPAY_APP_ID: "2021000123456789",
  ALIPAY_PRIVATE_KEY: "fake_alipay_private_key",
  ALIPAY_PUBLIC_KEY: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAtestkey",
  WECHAT_MODE: "test",
  WECHAT_APP_ID: "wx1234567890",
  WECHAT_MCH_ID: "1900000109",
  WECHAT_MCH_SERIAL_NO: "1DDE55AD98ED71D6EDD4A4A16996DE7B47773A8C",
  WECHAT_PRIVATE_KEY: "fake_wechat_private_key",
  WECHAT_API_V3_KEY: "0123456789abcdef0123456789abcdef",
  WECHAT_PUBLIC_KEY: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAwechat",
  WECHAT_PUBLIC_KEY_ID: "PUB_KEY_ID_0123456789",
  WECHAT_CHECKOUT_MODE: "qrcode",
};

beforeEach(() => {
  vi.clearAllMocks();
  state.createdOrders.length = 0;
  state.providerCalls.length = 0;
  state.webhookCalls.length = 0;
  for (const key of Object.keys(state.env)) delete state.env[key];
  Object.assign(state.env, MULTI_ENV);
});

test("enabledPaymentProviders and configuredPaymentProviders support concurrent providers and preserve single-provider fallback", () => {
  expect(enabledPaymentProviders({ PAYMENT_PROVIDERS: "stripe, alipay, wechat, stripe" })).toEqual([
    "stripe",
    "alipay",
    "wechat",
  ]);
  expect(
    enabledPaymentProviders({ PAYMENT_PROVIDERS: "none", PAYMENT_PROVIDER: "stripe" }),
  ).toEqual([]);
  expect(enabledPaymentProviders({ PAYMENT_PROVIDER: "creem" })).toEqual(["creem"]);
  expect(enabledPaymentProviders({})).toEqual(["stripe"]);

  expect(configuredPaymentProviders(state.env)).toEqual(["stripe", "alipay", "wechat"]);
  expect(billingConfigured(state.env)).toBe(true);
  expect(billingMode(state.env)).toBe("test");
});

test("dual-currency cnyAmountCents enables Alipay and WeChat alongside Stripe for one-time credit packs", () => {
  expect(catalogChannels(state.env)).toEqual({
    pro: ["stripe"],
    "credit-pack": ["stripe", "alipay", "wechat"],
  });
  expect(catalogProviderPrices(state.env, "stripe")).toEqual({
    pro: "price_pro_monthly",
    "credit-pack": "price_pack_usd",
  });
  expect(catalogProviderPrices(state.env, "alipay")).toEqual({
    pro: null,
    "credit-pack": "alipay_direct_credit-pack",
  });
  expect(catalogProviderPrices(state.env, "wechat")).toEqual({
    pro: null,
    "credit-pack": "wechat_direct_credit-pack",
  });
  expect(catalogCnyPrices()).toEqual({
    pro: null,
    "credit-pack": 2900,
  });
});

test("createOrderCheckout routes USD to Stripe and CNY cnyAmountCents to WeChat QR and Alipay", async () => {
  const user = { id: "usr_1", name: "Ada", email: "ada@example.test" };

  const stripeCheckout = await createOrderCheckout(
    user,
    "credit-pack",
    crypto.randomUUID(),
    "req_stripe",
    undefined,
    "stripe",
  );
  expect(stripeCheckout.provider).toBe("stripe");
  expect(stripeCheckout.checkoutMode).toBe("redirect");
  expect(stripeCheckout.qrCodeSvg).toBeUndefined();
  expect(state.providerCalls[0]).toMatchObject({
    name: "stripe",
    params: { amountCents: 900, currency: "usd", priceId: "price_pack_usd" },
  });

  const wechatCheckout = await createOrderCheckout(
    user,
    "credit-pack",
    crypto.randomUUID(),
    "req_wechat",
    undefined,
    "wechat",
  );
  expect(wechatCheckout.provider).toBe("wechat");
  expect(wechatCheckout.checkoutMode).toBe("qrcode");
  expect(wechatCheckout.url).toMatch(/^weixin:\/\/wxpay\/bizpayurl\?pr=/);
  expect(wechatCheckout.qrCodeSvg).toContain("<svg");
  expect(state.providerCalls[1]).toMatchObject({
    name: "wechat",
    params: { amountCents: 2900, currency: "cny", priceId: "wechat_direct_credit-pack" },
  });

  const alipayCheckout = await createOrderCheckout(
    user,
    "credit-pack",
    crypto.randomUUID(),
    "req_alipay",
    undefined,
    "alipay",
  );
  expect(alipayCheckout.provider).toBe("alipay");
  expect(alipayCheckout.checkoutMode).toBe("redirect");
  expect(state.providerCalls[2]).toMatchObject({
    name: "alipay",
    params: { amountCents: 2900, currency: "cny", priceId: "alipay_direct_credit-pack" },
  });

  await expect(
    createOrderCheckout(user, "pro", crypto.randomUUID(), "req_sub_wx", undefined, "wechat"),
  ).rejects.toBeInstanceOf(CheckoutConflict);
});

test("multi-provider webhooks accept all enabled providers and reject disabled providers with 404", async () => {
  const app = new Hono<AppBindings>();
  app.use("*", async (c, next) => {
    c.header("X-Request-Id", "req_test");
    await next();
  });
  registerBillingRoutes(app);

  const stripeRes = await app.request("https://app.example.test/api/webhooks/stripe", {
    method: "POST",
    body: "{}",
  });
  expect(stripeRes.status).toBe(200);

  const alipayRes = await app.request("https://app.example.test/api/webhooks/alipay", {
    method: "POST",
    body: "trade_status=TRADE_SUCCESS",
  });
  expect(alipayRes.status).toBe(200);
  expect(await alipayRes.text()).toBe("success");

  const wechatRes = await app.request("https://app.example.test/api/webhooks/wechat", {
    method: "POST",
    body: "{}",
  });
  expect(wechatRes.status).toBe(200);
  expect(await wechatRes.json()).toEqual({ code: "SUCCESS", message: "OK" });

  const creemRes = await app.request("https://app.example.test/api/webhooks/creem", {
    method: "POST",
    body: "{}",
  });
  expect(creemRes.status).toBe(404);
  expect(state.webhookCalls).toEqual(["stripe", "alipay", "wechat"]);
});
