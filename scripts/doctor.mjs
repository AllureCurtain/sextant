#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkWorkspaceSchemaParity } from "./check-schema-parity.mjs";

/**
 * Local developer readiness & configuration diagnostic CLI (`pnpm doctor`).
 *
 * Inspects public `site.ts`, `apps/saas/wrangler.jsonc`, `apps/saas/.dev.vars`,
 * billing provider key/mode alignment (`stripe` vs `creem`), auth secret entropy,
 * database settings, and localized Markdown blog files — printing actionable
 * fix instructions without making network calls or exposing secret values.
 */

export function parseDotEnv(raw) {
  const vars = {};
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

export function stripJsoncComments(raw) {
  let out = "";
  let inString = false;
  let escape = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    const next = raw[i + 1];
    if (inString) {
      out += ch;
      if (escape) {
        escape = false;
      } else if (ch === "\\") {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === "/" && next === "/") {
      while (i < raw.length && raw[i] !== "\n") i += 1;
      out += "\n";
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < raw.length && !(raw[i] === "*" && raw[i + 1] === "/")) i += 1;
      i += 1;
      continue;
    }
    out += ch;
  }
  return out.replace(/,\s*([}\]])/g, "$1");
}

export function inspectWorkspace(rootDir) {
  const checks = [];
  const push = (status, area, message, fix = null) => {
    checks.push({ status, area, message, ...(fix ? { fix } : {}) });
  };

  // 1. Public site configuration
  const sitePath = resolve(rootDir, "packages/site-config/src/site.ts");
  if (!existsSync(sitePath)) {
    push("error", "site-config", "Missing packages/site-config/src/site.ts");
  } else {
    const siteSrc = readFileSync(sitePath, "utf8");
    const isTemplateMode = /homepage:\s*"template"/.test(siteSrc);
    if (isTemplateMode) {
      push(
        "info",
        "site-config",
        'Running in upstream template storefront mode (`homepage: "template"`).',
        'Run `pnpm project:create --target ../my-app` or set `homepage: "product"` in packages/site-config/src/site.ts when rebranding.',
      );
    } else {
      push("ok", "site-config", 'Product homepage mode active (`homepage: "product"`).');
    }
  }

  // 2. Wrangler configuration + dev vars merge
  const wranglerPath = resolve(rootDir, "apps/saas/wrangler.jsonc");
  let wranglerVars = {};
  if (existsSync(wranglerPath)) {
    try {
      const parsed = JSON.parse(stripJsoncComments(readFileSync(wranglerPath, "utf8")));
      wranglerVars = parsed.vars ?? {};
      push("ok", "wrangler", `SaaS Worker config loaded (${parsed.name ?? "unnamed"}).`);
    } catch {
      push("error", "wrangler", "Could not parse apps/saas/wrangler.jsonc");
    }
  } else {
    push("error", "wrangler", "Missing apps/saas/wrangler.jsonc");
  }

  const devVarsPath = resolve(rootDir, "apps/saas/.dev.vars");
  const hasDevVars = existsSync(devVarsPath);
  const devVars = hasDevVars ? parseDotEnv(readFileSync(devVarsPath, "utf8")) : {};
  const merged = { ...wranglerVars, ...devVars };

  if (!hasDevVars) {
    push(
      "warn",
      "dev-vars",
      "apps/saas/.dev.vars does not exist yet.",
      "Copy apps/saas/.dev.vars.example to apps/saas/.dev.vars and generate BETTER_AUTH_SECRET (`openssl rand -base64 32`).",
    );
  } else {
    const secret = merged.BETTER_AUTH_SECRET ?? "";
    if (secret.length < 32 || secret.includes("replace-with")) {
      push(
        "error",
        "auth",
        "BETTER_AUTH_SECRET in apps/saas/.dev.vars is missing or shorter than 32 characters.",
        "Set BETTER_AUTH_SECRET to at least 32 random bytes (`openssl rand -base64 32`).",
      );
    } else {
      push("ok", "auth", "BETTER_AUTH_SECRET is present with strong entropy (>= 32 chars).");
    }
  }

  // 3. Database configuration
  const dbProvider = merged.DATABASE_PROVIDER || "d1";
  if (dbProvider === "postgres") {
    if (!merged.DATABASE_URL && !merged.HYPERDRIVE) {
      push(
        "error",
        "database",
        "DATABASE_PROVIDER=postgres requires DATABASE_URL in apps/saas/.dev.vars for local development.",
        "Set DATABASE_URL=postgresql://... and run `pnpm db:migrate:postgres`.",
      );
    } else {
      push("ok", "database", "PostgreSQL provider selected with connection URL configured.");
    }
  } else if (dbProvider === "d1") {
    push("ok", "database", "Cloudflare D1 local provider active (`pnpm db:migrate:local`).");
  } else {
    push(
      "error",
      "database",
      `Unsupported DATABASE_PROVIDER="${dbProvider}".`,
      "Use d1 or postgres.",
    );
  }

  // 4. Billing provider validation (Stripe vs Creem vs none)
  const paymentProvider = merged.PAYMENT_PROVIDER || "stripe";
  if (paymentProvider === "none") {
    push("ok", "billing", "Billing disabled (`PAYMENT_PROVIDER=none`).");
  } else if (paymentProvider === "stripe") {
    const mode = merged.STRIPE_MODE || "test";
    const key = merged.STRIPE_SECRET_KEY || "";
    const wh = merged.STRIPE_WEBHOOK_SECRET || "";
    const price = merged.STRIPE_PRICE_ID || "";
    if (!key && !wh) {
      push(
        "info",
        "billing",
        "Stripe selected (`PAYMENT_PROVIDER=stripe`), awaiting local test keys.",
        "Add STRIPE_SECRET_KEY (sk_test_...), STRIPE_WEBHOOK_SECRET (whsec_...), and STRIPE_PRICE_ID in apps/saas/.dev.vars, or run `pnpm stripe:setup`.",
      );
    } else {
      const expectedPrefix = mode === "live" ? "sk_live_" : "sk_test_";
      if (!key.startsWith(expectedPrefix)) {
        push(
          "error",
          "billing",
          `STRIPE_SECRET_KEY prefix does not match STRIPE_MODE=${mode} (expected ${expectedPrefix}...).`,
          `Use a ${expectedPrefix}... key or update STRIPE_MODE.`,
        );
      } else if (!wh.startsWith("whsec_")) {
        push(
          "warn",
          "billing",
          "STRIPE_WEBHOOK_SECRET is missing or does not start with whsec_.",
          "Run `stripe listen --forward-to localhost:3000/api/webhooks/stripe` and copy the signing secret.",
        );
      } else if (!price) {
        push(
          "warn",
          "billing",
          "STRIPE_PRICE_ID is unset; paid subscription checkout cards will show Unavailable.",
          "Run `pnpm stripe:catalog` or set STRIPE_PRICE_ID=price_...",
        );
      } else {
        push(
          "ok",
          "billing",
          `Stripe (${mode} mode) keys, webhook secret, and catalog configured.`,
        );
      }
    }
  } else if (paymentProvider === "creem") {
    const mode = merged.CREEM_MODE || "test";
    const key = merged.CREEM_API_KEY || "";
    const wh = merged.CREEM_WEBHOOK_SECRET || "";
    const prod = merged.CREEM_PRO_PRODUCT_ID || "";
    if (!key && !wh) {
      push(
        "info",
        "billing",
        "Creem Merchant-of-Record selected (`PAYMENT_PROVIDER=creem`), awaiting sandbox keys.",
        "Add CREEM_API_KEY (creem_test_...), CREEM_WEBHOOK_SECRET, and CREEM_PRO_PRODUCT_ID in apps/saas/.dev.vars, then run `pnpm creem:catalog`.",
      );
    } else {
      const expectedPrefix = mode === "live" ? "creem_live_" : "creem_test_";
      if (!key.startsWith(expectedPrefix)) {
        push(
          "error",
          "billing",
          `CREEM_API_KEY prefix does not match CREEM_MODE=${mode} (expected ${expectedPrefix}...).`,
          `Use a ${expectedPrefix}... API key or update CREEM_MODE.`,
        );
      } else if (wh.length < 16) {
        push(
          "error",
          "billing",
          "CREEM_WEBHOOK_SECRET must be at least 16 characters for HMAC-SHA256 verification.",
          "Copy your webhook signing secret from the Creem dashboard (/api/webhooks/creem).",
        );
      } else if (!prod) {
        push(
          "warn",
          "billing",
          "CREEM_PRO_PRODUCT_ID is unset; subscription checkout cards will show Unavailable.",
          "Set CREEM_PRO_PRODUCT_ID=prod_... and run `pnpm creem:catalog`.",
        );
      } else {
        push(
          "ok",
          "billing",
          `Creem MoR (${mode} mode) API key, HMAC secret, and catalog configured.`,
        );
      }
    }
  } else if (paymentProvider === "alipay") {
    const mode = merged.ALIPAY_MODE || "test";
    const appId = merged.ALIPAY_APP_ID || "";
    const priv = merged.ALIPAY_PRIVATE_KEY || "";
    const pub = merged.ALIPAY_PUBLIC_KEY || "";
    if (!appId && !priv && !pub) {
      push(
        "info",
        "billing",
        "Alipay OpenAPI V3 selected (`PAYMENT_PROVIDER=alipay`), awaiting sandbox/merchant RSA2 keys.",
        "Add ALIPAY_APP_ID, ALIPAY_PRIVATE_KEY, and ALIPAY_PUBLIC_KEY in apps/saas/.dev.vars, and price credit packs in CNY.",
      );
    } else if (!appId || !priv || pub.length < 32) {
      push(
        "error",
        "billing",
        "Alipay configuration requires ALIPAY_APP_ID, ALIPAY_PRIVATE_KEY, and ALIPAY_PUBLIC_KEY.",
        "Configure all three Alipay V3 credentials and point notifications to /api/webhooks/alipay.",
      );
    } else {
      push("ok", "billing", `Alipay OpenAPI V3 (${mode} mode) app ID and RSA2 keys configured.`);
    }
  } else if (paymentProvider === "wechat") {
    const mode = merged.WECHAT_MODE || "test";
    const appId = merged.WECHAT_APP_ID || "";
    const mchId = merged.WECHAT_MCH_ID || "";
    const serial = merged.WECHAT_MCH_SERIAL_NO || "";
    const priv = merged.WECHAT_PRIVATE_KEY || "";
    const v3Key = merged.WECHAT_API_V3_KEY || "";
    const pub = merged.WECHAT_PUBLIC_KEY || "";
    const pubId = merged.WECHAT_PUBLIC_KEY_ID || "";
    if (!appId && !mchId && !priv) {
      push(
        "info",
        "billing",
        "WeChat Pay API V3 selected (`PAYMENT_PROVIDER=wechat`), awaiting merchant credentials.",
        "Add WECHAT_APP_ID, WECHAT_MCH_ID, WECHAT_MCH_SERIAL_NO, WECHAT_PRIVATE_KEY, WECHAT_API_V3_KEY, WECHAT_PUBLIC_KEY, and WECHAT_PUBLIC_KEY_ID.",
      );
    } else if (
      !appId ||
      !mchId ||
      !serial ||
      !priv ||
      Buffer.byteLength(v3Key) !== 32 ||
      !pub ||
      !pubId
    ) {
      push(
        "error",
        "billing",
        "WeChat Pay API V3 requires complete merchant credentials, a 32-byte WECHAT_API_V3_KEY, and WECHAT_PUBLIC_KEY + WECHAT_PUBLIC_KEY_ID.",
        "Verify all WECHAT_* fields in apps/saas/.dev.vars and point notifications to /api/webhooks/wechat.",
      );
    } else {
      push(
        "ok",
        "billing",
        `WeChat Pay API V3 (${mode} mode) merchant credentials and AEAD key configured.`,
      );
    }
  } else {
    push(
      "error",
      "billing",
      `Unknown PAYMENT_PROVIDER="${paymentProvider}".`,
      "Set PAYMENT_PROVIDER to stripe, creem, alipay, wechat, or none.",
    );
  }

  // 5. Email delivery
  const emailProvider = merged.EMAIL_PROVIDER || (merged.RESEND_API_KEY ? "resend" : "test");
  if (emailProvider === "resend" && !merged.RESEND_API_KEY) {
    push(
      "error",
      "email",
      "EMAIL_PROVIDER=resend is set without RESEND_API_KEY.",
      "Set RESEND_API_KEY=re_... and EMAIL_FROM, or switch EMAIL_PROVIDER=test for local development.",
    );
  } else {
    push("ok", "email", `Transactional email mode: ${emailProvider}.`);
  }

  // 6. Dual-database schema parity (when both schema files are present)
  const d1Schema = resolve(rootDir, "apps/saas/src/db/schema.ts");
  const pgSchema = resolve(rootDir, "apps/saas/src/db/postgres-schema.ts");
  if (existsSync(d1Schema) && existsSync(pgSchema)) {
    const parity = checkWorkspaceSchemaParity(rootDir);
    if (!parity.ok) {
      push(
        "error",
        "schema",
        `D1 and PostgreSQL schemas drifted (${parity.issues[0]}).`,
        "Run `pnpm check:schema` to inspect all table/column mismatches.",
      );
    } else {
      push(
        "ok",
        "schema",
        `D1 and PostgreSQL schemas match 1-to-1 (${parity.tableCount} tables verified).`,
      );
    }
  }

  // 7. Blog & i18n files
  const blogDir = resolve(rootDir, "apps/saas/src/content/blog");
  if (existsSync(blogDir)) {
    const mdFiles = readdirSync(blogDir).filter((f) => f.endsWith(".md"));
    const localized = mdFiles.filter((f) => /\.(es|fr)\.md$/.test(f));
    push(
      "ok",
      "content",
      `Found ${mdFiles.length} SaaS Markdown blog files (${localized.length} localized translations).`,
    );
  }

  const hasErrors = checks.some((c) => c.status === "error");
  return { ok: !hasErrors, checks };
}

function formatReport(result) {
  const icons = {
    ok: "[OK]  ",
    info: "[INFO]",
    warn: "[WARN]",
    error: "[FAIL]",
  };
  const lines = ["Sextant Workspace Doctor", ""];
  for (const item of result.checks) {
    lines.push(`${icons[item.status]} (${item.area}) ${item.message}`);
    if (item.fix) {
      lines.push(`       -> ${item.fix}`);
    }
  }
  lines.push("");
  lines.push(
    result.ok
      ? "Workspace passed readiness checks. Run `pnpm dev:saas` and `pnpm dev:content` to start building."
      : "Resolve the [FAIL] items above and re-run `pnpm doctor`.",
  );
  return lines.join("\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
  const report = inspectWorkspace(root);
  console.log(formatReport(report));
  process.exitCode = report.ok ? 0 : 1;
}
