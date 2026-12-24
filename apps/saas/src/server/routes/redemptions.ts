import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { executeAdminMutation, hasAdminScope, resolveAdminActor } from "../admin-engine";
import {
  adminCreateRedemptionCodeSchema,
  adminRedemptionCodeSchema,
  adminRevokeRedemptionCodeSchema,
  creditLotsResponseSchema,
  creditRedemptionsResponseSchema,
  idempotencyKeySchema,
  redeemCodeRequestSchema,
  redeemCodeResponseSchema,
} from "../api";
import { getStore } from "../data";
import { getEnv } from "../env";
import { actorHasScope, hashApiKey, requireActor, requireUser, type ApiApp } from "../http-context";
import { generateRedemptionCode, normalizeRedemptionCode } from "../redemption-code";

export { generateRedemptionCode, normalizeRedemptionCode };

const pageOffset = z
  .string()
  .regex(/^[0-9]{1,7}$/)
  .default("0")
  .transform(Number);

function extractControlFields(raw: unknown): {
  dryRun: boolean;
  reason?: string;
  rest: unknown;
} {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const record = raw as Record<string, unknown>;
    const { dryRun, reason, ...rest } = record;
    return {
      dryRun: dryRun === true,
      reason: typeof reason === "string" && reason.trim().length > 0 ? reason.trim() : undefined,
      rest,
    };
  }
  return { dryRun: false, rest: raw };
}

export function registerRedemptionRoutes(app: ApiApp) {
  app.get("/api/credits/lots", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, ["read", "credits"]))
      return c.json({ error: "API key lacks required scope" }, 403);
    const store = getStore();
    const entitlement = await store.credits.ensure(actor.userId);
    const lots = await store.credits.lots(actor.userId);
    return c.json(
      creditLotsResponseSchema.parse({
        credits: entitlement.credits,
        creditDebt: entitlement.creditDebt,
        lots,
      }),
    );
  });

  app.post(
    "/api/credits/redeem",
    bodyLimit({ maxSize: 2048, onError: (c) => c.json({ error: "request too large" }, 413) }),
    async (c) => {
      const session = await requireUser(c.req.raw);
      if (!session) return c.json({ error: "unauthorized" }, 401);

      const key = idempotencyKeySchema.safeParse(c.req.header("Idempotency-Key"));
      if (!key.success) return c.json({ error: "UUID Idempotency-Key required" }, 400);

      const parsed = redeemCodeRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) {
        return c.json({ error: "Invalid or unavailable redemption code" }, 400);
      }

      let normalized: string;
      try {
        normalized = normalizeRedemptionCode(parsed.data.code);
      } catch {
        return c.json({ error: "Invalid or unavailable redemption code" }, 400);
      }

      const codeHash = await hashApiKey(normalized);
      const result = await getStore().redemptions.redeem({
        userId: session.user.id,
        codeHash,
        requestKey: key.data,
        now: Date.now(),
      });
      if (!result.ok) {
        return c.json({ error: "Invalid or unavailable redemption code" }, 400);
      }

      return c.json(
        redeemCodeResponseSchema.parse({
          ok: true,
          replayed: result.replayed,
          credits: result.credits,
          receipt: result.receipt,
        }),
        result.replayed ? 200 : 201,
      );
    },
  );

  app.get("/api/credits/redemptions", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
    if (!actorHasScope(actor, ["read", "credits"]))
      return c.json({ error: "API key lacks required scope" }, 403);
    const redemptions = await getStore().redemptions.listUserRedemptions(actor.userId);
    return c.json(creditRedemptionsResponseSchema.parse({ redemptions }));
  });

  app.get("/api/admin/redemption-codes", async (c) => {
    const actor = await resolveAdminActor(c);
    if (!actor || !hasAdminScope(actor, "redemptions:read", "credits")) {
      return c.json({ error: "forbidden" }, 403);
    }
    const offset = pageOffset.safeParse(c.req.query("cursor"));
    if (!offset.success) return c.json({ error: "Invalid cursor" }, 400);
    const page = await getStore().redemptions.listCodes(offset.data);
    return c.json({
      codes: page.codes.map((row) => adminRedemptionCodeSchema.parse(row)),
      next: page.next,
    });
  });

  app.post(
    "/api/admin/redemption-codes",
    bodyLimit({ maxSize: 4096, onError: (c) => c.json({ error: "request too large" }, 413) }),
    async (c) => {
      const actor = await resolveAdminActor(c);
      if (!actor || !hasAdminScope(actor, "redemptions:write", "credits")) {
        return c.json({ error: "forbidden" }, 403);
      }
      if (actor.channel === "session" && c.req.header("origin") !== getEnv().PUBLIC_SITE_URL) {
        return c.json({ error: "invalid origin" }, 403);
      }

      const rawBody = await c.req.json().catch(() => null);
      const { dryRun, reason, rest } = extractControlFields(rawBody);
      const parsed = adminCreateRedemptionCodeSchema.safeParse(rest);
      if (!parsed.success) {
        return c.json({ error: "Invalid redemption code parameters" }, 400);
      }

      const store = getStore();
      return executeAdminMutation(c, actor, {
        operation: "redemptions.create",
        capability: "credits",
        requiredScope: "redemptions:write",
        riskContext: {
          credits: parsed.data.credits,
          maxTotalClaims: parsed.data.maxTotalClaims,
        },
        targetType: "redemption_code",
        targetId: parsed.data.name,
        reason: reason ?? `create_redemption_code:${parsed.data.name}`,
        payload: parsed.data,
        dryRun,
        preview: async () => ({
          name: parsed.data.name,
          credits: parsed.data.credits,
          maxTotalClaims: parsed.data.maxTotalClaims,
          totalCreditsExposure: parsed.data.credits * parsed.data.maxTotalClaims,
          maxPerUser: parsed.data.maxPerUser,
          lotTtlDays: parsed.data.lotTtlDays ?? null,
          expiresInDays: parsed.data.expiresInDays ?? null,
        }),
        // Never persist the raw redemption code in admin_idempotency cache.
        redactForCache: (res) => ({
          record: (res as { record?: unknown }).record,
          codeRedacted: true,
        }),
        execute: async () => {
          const rawCode = generateRedemptionCode();
          const codeHash = await hashApiKey(normalizeRedemptionCode(rawCode));
          const expiresAt =
            parsed.data.expiresInDays != null
              ? Date.now() + parsed.data.expiresInDays * 86_400_000
              : null;
          const lotTtlDays = parsed.data.lotTtlDays ?? null;
          const record = await store.redemptions.createCode({
            id: crypto.randomUUID(),
            name: parsed.data.name,
            codeHash,
            credits: parsed.data.credits,
            maxTotalClaims: parsed.data.maxTotalClaims,
            maxPerUser: parsed.data.maxPerUser,
            lotTtlDays,
            expiresAt,
            createdBy: actor.actorId,
          });
          const publicRecord = adminRedemptionCodeSchema.parse(record);
          return {
            status: 201,
            body: { code: rawCode, record: publicRecord },
            afterJson: JSON.stringify({ record: publicRecord }),
          };
        },
      });
    },
  );

  app.post(
    "/api/admin/redemption-codes/revoke",
    bodyLimit({ maxSize: 2048, onError: (c) => c.json({ error: "request too large" }, 413) }),
    async (c) => {
      const actor = await resolveAdminActor(c);
      if (!actor || !hasAdminScope(actor, "redemptions:write", "credits")) {
        return c.json({ error: "forbidden" }, 403);
      }
      if (actor.channel === "session" && c.req.header("origin") !== getEnv().PUBLIC_SITE_URL) {
        return c.json({ error: "invalid origin" }, 403);
      }

      const rawBody = await c.req.json().catch(() => null);
      const { dryRun, reason, rest } = extractControlFields(rawBody);
      const parsed = adminRevokeRedemptionCodeSchema.safeParse(rest);
      if (!parsed.success) {
        return c.json({ error: "Invalid redemption code identifier" }, 400);
      }

      const store = getStore();
      return executeAdminMutation(c, actor, {
        operation: "redemptions.revoke",
        capability: "credits",
        requiredScope: "redemptions:write",
        targetType: "redemption_code",
        targetId: parsed.data.id,
        reason: reason ?? "revoke_redemption_code",
        payload: parsed.data,
        dryRun,
        preview: async () => ({ id: parsed.data.id }),
        execute: async () => {
          const revoked = await store.redemptions.revokeCode(parsed.data.id);
          return {
            status: 200,
            body: { ok: true, revoked },
            afterJson: JSON.stringify({ id: parsed.data.id, revoked }),
          };
        },
      });
    },
  );
}
