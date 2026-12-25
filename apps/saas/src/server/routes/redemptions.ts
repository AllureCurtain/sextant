import { bodyLimit } from "hono/body-limit";
import { executeAdminMutation, hasAdminScope, resolveAdminActor } from "../admin-engine";
import {
  buildRedemptionCreateSpec,
  buildRedemptionRevokeSpec,
  extractControlFields,
  pageOffset,
} from "../admin-handlers";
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

      return executeAdminMutation(
        c,
        actor,
        buildRedemptionCreateSpec({ actor, input: parsed.data, reason, dryRun }),
      );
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

      return executeAdminMutation(
        c,
        actor,
        buildRedemptionRevokeSpec({ id: parsed.data.id, reason, dryRun }),
      );
    },
  );
}
