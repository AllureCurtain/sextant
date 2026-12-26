import { createCipheriv, createSign, generateKeyPairSync, randomBytes } from "node:crypto";
import { beforeEach, expect, test, vi } from "vitest";

const { privateKey: alipayGatewayPriv, publicKey: alipayGatewayPub } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const { privateKey: alipayRotatedPriv, publicKey: alipayRotatedPub } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const { privateKey: appPriv } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const { privateKey: wechatPlatformPriv, publicKey: wechatPlatformPub } = generateKeyPairSync(
  "rsa",
  {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  },
);

const env = vi.hoisted(() => ({
  APP_ENV: "test",
  PAYMENT_PROVIDER: "alipay",
  PUBLIC_SITE_URL: "https://app.example.test",
  ALIPAY_MODE: "test",
  ALIPAY_APP_ID: "2021000123456789",
  ALIPAY_PRIVATE_KEY: "",
  ALIPAY_PUBLIC_KEY: "",
  ALIPAY_SELLER_ID: "2088102146225135",
  WECHAT_MODE: "test",
  WECHAT_CHECKOUT_MODE: "qrcode",
  WECHAT_APP_ID: "wx1234567890abcdef",
  WECHAT_MCH_ID: "1900000109",
  WECHAT_MCH_SERIAL_NO: "1DDE55AD98ED71D6EDD4A4A16996DE7B47773A8C",
  WECHAT_PRIVATE_KEY: "",
  WECHAT_API_V3_KEY: "0123456789abcdef0123456789abcdef",
  WECHAT_PUBLIC_KEY: "",
  WECHAT_PUBLIC_KEY_ID: "PUB_KEY_ID_01190000010920261222001",
}));

vi.mock("../env", () => ({ getEnv: () => env }));

import { alipayProvider } from "./alipay";
import { alipayConfigured, billingConfigured, billingMode, wechatConfigured } from "./config";
import { wechatProvider } from "./wechat";

function signAlipayForm(fields: Record<string, string>, signingKey = alipayGatewayPriv): Request {
  const sorted = Object.entries(fields)
    .filter(([k, v]) => k !== "sign" && k !== "sign_type" && v !== "")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const signer = createSign("RSA-SHA256");
  signer.update(sorted, "utf8");
  const sign = signer.sign(signingKey, "base64");
  const body = new URLSearchParams({ ...fields, sign_type: "RSA2", sign }).toString();
  return new Request("https://app.example.test/api/webhooks/alipay", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
}

function signWechatWebhook(
  eventType: string,
  originalType: "transaction" | "refund",
  plaintextResource: Record<string, unknown>,
  eventId = "evt_wechat_1",
): Request {
  const nonce = randomBytes(6).toString("hex");
  const associatedData = originalType;
  const cipher = createCipheriv(
    "aes-256-gcm",
    Buffer.from(env.WECHAT_API_V3_KEY, "utf8"),
    Buffer.from(nonce, "utf8"),
  );
  cipher.setAAD(Buffer.from(associatedData, "utf8"));
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(plaintextResource), "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const headerNonce = randomBytes(8).toString("hex");
  const envelope = {
    id: eventId,
    create_time: new Date().toISOString(),
    resource_type: "encrypt-resource",
    event_type: eventType,
    resource: {
      original_type: originalType,
      algorithm: "AEAD_AES_256_GCM",
      ciphertext: encrypted.toString("base64"),
      associated_data: associatedData,
      nonce,
    },
  };
  const rawBody = JSON.stringify(envelope);
  const signMessage = `${timestamp}\n${headerNonce}\n${rawBody}\n`;
  const signer = createSign("RSA-SHA256");
  signer.update(signMessage, "utf8");
  const signature = signer.sign(wechatPlatformPriv, "base64");
  return new Request("https://app.example.test/api/webhooks/wechat", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "wechatpay-timestamp": timestamp,
      "wechatpay-nonce": headerNonce,
      "wechatpay-serial": env.WECHAT_PUBLIC_KEY_ID,
      "wechatpay-signature": signature,
    },
    body: rawBody,
  });
}

beforeEach(() => {
  env.PAYMENT_PROVIDER = "alipay";
  env.ALIPAY_MODE = "test";
  env.ALIPAY_PRIVATE_KEY = appPriv;
  env.ALIPAY_PUBLIC_KEY = alipayGatewayPub;
  env.WECHAT_MODE = "test";
  env.WECHAT_CHECKOUT_MODE = "qrcode";
  env.WECHAT_PRIVATE_KEY = appPriv;
  env.WECHAT_PUBLIC_KEY = wechatPlatformPub;
});

test("alipay and wechat configuration checks validate RSA2/AEAD credentials and live origin guards", () => {
  expect(alipayConfigured(env)).toBe(true);
  expect(billingConfigured(env)).toBe(true);
  expect(billingMode(env)).toBe("test");
  expect(alipayConfigured({ ...env, ALIPAY_MODE: "live" })).toBe(false);

  const wechatEnv = { ...env, PAYMENT_PROVIDER: "wechat" };
  expect(wechatConfigured(wechatEnv)).toBe(true);
  expect(billingConfigured(wechatEnv)).toBe(true);
  expect(billingMode(wechatEnv)).toBe("test");
  expect(wechatConfigured({ ...wechatEnv, WECHAT_API_V3_KEY: "short_key" })).toBe(false);
});

test("alipay webhook verifies RSA2 signatures (including rotated keys) and normalizes CNY payment and refund", async () => {
  env.ALIPAY_PUBLIC_KEY = `${alipayGatewayPub}||${alipayRotatedPub}`;
  const passback = encodeURIComponent(
    JSON.stringify({
      orderId: "ord_ali_1",
      userId: "user_ali_1",
      priceId: "alipay_direct_credit-pack",
      application: "sextant",
      origin: "https://app.example.test",
    }),
  );
  const paid = await alipayProvider.handleWebhook(
    signAlipayForm(
      {
        notify_id: "notify_ali_1",
        notify_time: "2026-12-22 12:00:00",
        app_id: env.ALIPAY_APP_ID,
        seller_id: env.ALIPAY_SELLER_ID,
        out_trade_no: "ord_ali_1",
        trade_no: "202612222200145678",
        trade_status: "TRADE_SUCCESS",
        total_amount: "29.00",
        buyer_open_id: "074a1CcTG1LelxKe4xQC0zgNdId0nxi95b5lsNpazWYoCo5",
        passback_params: passback,
      },
      alipayRotatedPriv,
    ),
  );
  expect(paid).toMatchObject({
    id: "notify_ali_1",
    action: "checkout",
    orderId: "ord_ali_1",
    userId: "user_ali_1",
    customerId: "074a1CcTG1LelxKe4xQC0zgNdId0nxi95b5lsNpazWYoCo5",
    priceId: "alipay_direct_credit-pack",
    mode: "payment",
    amountCents: 2900,
    currency: "cny",
    status: "paid",
    settlement: {
      id: "alipay_tx:202612222200145678",
      paymentIntentId: "202612222200145678",
      amountCents: 2900,
      currency: "cny",
    },
  });

  const refund = await alipayProvider.handleWebhook(
    signAlipayForm({
      notify_id: "notify_ali_refund_1",
      notify_time: "2026-12-22 12:10:00",
      gmt_refund: "2026-12-22 12:09:58",
      app_id: env.ALIPAY_APP_ID,
      seller_id: env.ALIPAY_SELLER_ID,
      out_trade_no: "ord_ali_1",
      trade_no: "202612222200145678",
      out_biz_no: "ref_ali_1",
      trade_status: "TRADE_SUCCESS",
      total_amount: "29.00",
      refund_fee: "14.50",
      send_back_fee: "14.50",
      buyer_open_id: "074a1CcTG1LelxKe4xQC0zgNdId0nxi95b5lsNpazWYoCo5",
    }),
  );
  expect(refund).toMatchObject({
    id: "notify_ali_refund_1",
    action: "refund",
    paymentIntentId: "202612222200145678",
    amountCents: 2900,
    refundedCents: 1450,
    currency: "cny",
  });
});

test("wechat webhook verifies RSA-SHA256 + AES-256-GCM notifications and normalizes CNY payment and refund", async () => {
  env.PAYMENT_PROVIDER = "wechat";
  const attach = JSON.stringify({
    userId: "user_wx_1",
    priceId: "wechat_direct_credit-pack",
    application: "sextant",
  });
  const paid = await wechatProvider.handleWebhook(
    signWechatWebhook("TRANSACTION.SUCCESS", "transaction", {
      appid: env.WECHAT_APP_ID,
      mchid: env.WECHAT_MCH_ID,
      out_trade_no: "ord_wx_1",
      transaction_id: "4200002109202612221234567890",
      trade_state: "SUCCESS",
      success_time: "2026-12-22T12:00:00+08:00",
      payer: { openid: "oUpF8uMuAJO_M2pxb1Q9zNjWeS6o" },
      amount: { total: 2900, currency: "CNY" },
      attach,
    }),
  );
  expect(paid).toMatchObject({
    id: "evt_wechat_1",
    action: "checkout",
    orderId: "ord_wx_1",
    userId: "user_wx_1",
    customerId: "oUpF8uMuAJO_M2pxb1Q9zNjWeS6o",
    priceId: "wechat_direct_credit-pack",
    mode: "payment",
    amountCents: 2900,
    currency: "cny",
    status: "paid",
    settlement: {
      id: "wechat_tx:4200002109202612221234567890",
      paymentIntentId: "4200002109202612221234567890",
      amountCents: 2900,
      currency: "cny",
    },
  });

  const refund = await wechatProvider.handleWebhook(
    signWechatWebhook(
      "REFUND.SUCCESS",
      "refund",
      {
        mchid: env.WECHAT_MCH_ID,
        out_trade_no: "ord_wx_1",
        transaction_id: "4200002109202612221234567890",
        out_refund_no: "ref_wx_1",
        refund_id: "5030040567202612220001",
        refund_status: "SUCCESS",
        success_time: "2026-12-22T12:05:00+08:00",
        amount: { total: 2900, refund: 2900, currency: "CNY" },
      },
      "evt_wechat_refund_1",
    ),
  );
  expect(refund).toMatchObject({
    id: "evt_wechat_refund_1",
    action: "refund",
    paymentIntentId: "4200002109202612221234567890",
    amountCents: 2900,
    refundedCents: 2900,
    currency: "cny",
    incrementalRefund: true,
  });
});

test("wechat H5 checkout forwards real clientIp and falls back to 127.0.0.1 when missing or sentinel", async () => {
  env.PAYMENT_PROVIDER = "wechat";
  env.WECHAT_CHECKOUT_MODE = "h5";
  const seenClientIps: string[] = [];
  const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
      scene_info?: { payer_client_ip?: string };
    };
    seenClientIps.push(body.scene_info?.payer_client_ip ?? "");
    return new Response(
      JSON.stringify({ h5_url: "https://pay.example.test/wechat-h5?prepay_id=1" }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  try {
    const baseParams = {
      orderId: "ord_wx_h5_1",
      userId: "user_wx_1",
      priceId: "wechat_direct_credit-pack",
      mode: "payment" as const,
      customerId: "wechat_pending_user_wx_1",
      amountCents: 2900,
      currency: "cny",
      successUrl: "https://app.example.test/dashboard",
      cancelUrl: "https://app.example.test/dashboard?cancelled=1",
    };
    await wechatProvider.createCheckout({ ...baseParams, clientIp: "203.0.113.5" });
    await wechatProvider.createCheckout({ ...baseParams, orderId: "ord_wx_h5_2" });
    await wechatProvider.createCheckout({
      ...baseParams,
      orderId: "ord_wx_h5_3",
      clientIp: "unknown",
    });
    await wechatProvider.createCheckout({
      ...baseParams,
      orderId: "ord_wx_h5_4",
      clientIp: "local",
    });
    expect(seenClientIps).toEqual(["203.0.113.5", "127.0.0.1", "127.0.0.1", "127.0.0.1"]);
  } finally {
    vi.unstubAllGlobals();
  }
});
