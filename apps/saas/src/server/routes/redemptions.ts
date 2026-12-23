import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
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
import { hashApiKey, isAdmin, requireActor, requireUser, type ApiApp } from "../http-context";
import { generateRedemptionCode, normalizeRedemptionCode } from "../redemption-code";

export { generateRedemptionCode, normalizeRedemptionCode };

const pageOffset = z
  .string()
  .regex(/^[0-9]{1,7}$/)
  .default("0")
  .transform(Number);

export function registerRedemptionRoutes(app: ApiApp) {
  app.get("/api/credits/lots", async (c) => {
    const actor = await requireActor(c.req.raw, { allowApiKey: true });
    if (!actor) return c.json({ error: "unauthorized" }, 401);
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
    const session = await requireUser(c.req.raw);
    if (!session) return c.json({ error: "unauthorized" }, 401);
    const redemptions = await getStore().redemptions.listUserRedemptions(session.user.id);
    return c.json(creditRedemptionsResponseSchema.parse({ redemptions }));
  });

  app.get("/api/admin/redemption-codes", async (c) => {
    if (c.req.header("authorization") !== undefined) {
      return c.json({ error: "Human session required" }, 403);
    }
    const session = await requireUser(c.req.raw);
    if (!session || !isAdmin(session)) return c.json({ error: "forbidden" }, 403);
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
      if (c.req.header("authorization") !== undefined) {
        return c.json({ error: "Human session required" }, 403);
      }
      const session = await requireUser(c.req.raw);
      if (!session || !isAdmin(session)) return c.json({ error: "forbidden" }, 403);
      if (c.req.header("origin") !== getEnv().PUBLIC_SITE_URL) {
        return c.json({ error: "invalid origin" }, 403);
      }

      const parsed = adminCreateRedemptionCodeSchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json({ error: "Invalid redemption code parameters" }, 400);
      }

      const rawCode = generateRedemptionCode();
      const codeHash = await hashApiKey(normalizeRedemptionCode(rawCode));
      const expiresAt =
        parsed.data.expiresInDays != null
          ? Date.now() + parsed.data.expiresInDays * 86_400_000
          : null;
      const lotTtlDays = parsed.data.lotTtlDays ?? null;

      const store = getStore();
      const record = await store.redemptions.createCode({
        id: crypto.randomUUID(),
        name: parsed.data.name,
        codeHash,
        credits: parsed.data.credits,
        maxTotalClaims: parsed.data.maxTotalClaims,
        maxPerUser: parsed.data.maxPerUser,
        lotTtlDays,
        expiresAt,
        createdBy: session.user.id,
      });

      await store.investigations.audit({
        actorId: session.user.id,
        keyId: null,
        channel: "session",
        operation: "redemption_code.create",
        outcome: "ok",
        requestId: c.res.headers.get("X-Request-Id")!,
      });

      return c.json({ code: rawCode, record: adminRedemptionCodeSchema.parse(record) }, 201);
    },
  );

  app.post(
    "/api/admin/redemption-codes/revoke",
    bodyLimit({ maxSize: 2048, onError: (c) => c.json({ error: "request too large" }, 413) }),
    async (c) => {
      if (c.req.header("authorization") !== undefined) {
        return c.json({ error: "Human session required" }, 403);
      }
      const session = await requireUser(c.req.raw);
      if (!session || !isAdmin(session)) return c.json({ error: "forbidden" }, 403);
      if (c.req.header("origin") !== getEnv().PUBLIC_SITE_URL) {
        return c.json({ error: "invalid origin" }, 403);
      }

      const parsed = adminRevokeRedemptionCodeSchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json({ error: "Invalid redemption code identifier" }, 400);
      }

      const store = getStore();
      const revoked = await store.redemptions.revokeCode(parsed.data.id);

      await store.investigations.audit({
        actorId: session.user.id,
        keyId: null,
        channel: "session",
        operation: "redemption_code.revoke",
        outcome: "ok",
        requestId: c.res.headers.get("X-Request-Id")!,
      });

      return c.json({ ok: true, revoked });
    },
  );
}
