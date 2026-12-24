import { capabilities, type Capability } from "@sextant/site-config";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import {
  adminCreditAdjustResultSchema,
  adminCreditAdjustSchema,
  adminPendingApprovalResponseSchema,
  adminProfile,
  appSettingDefaults,
  appSettingKeySchema,
  appSettingSchemas,
  operatorReports,
  type AdminKeyScope,
  type Report,
} from "../lib/admin-contract";
import { ADMIN_OPERATIONS, resolveOperationRisk } from "../lib/admin-operations";
import {
  adminCreateRedemptionCodeSchema,
  adminRedemptionCodeSchema,
  adminUserActionSchema,
} from "./api";
import { getStore } from "./data";
import { deferDataWork } from "./data/context";
import { getEnv } from "./env";
import { hashApiKey, requireUser, type AppContext } from "./http-context";
import { generateRedemptionCode, normalizeRedemptionCode } from "./redemption-code";

export interface AdminActor {
  actorId: string;
  sessionId: string | null;
  keyId: string | null;
  keyName: string | null;
  keyExpiresAt: number | null;
  channel: "session" | "api" | "mcp";
  role: string | null;
  profile: "admin" | "support" | "billing_ops" | "readonly_admin";
  isFullAdmin: boolean;
  scopes: AdminKeyScope[] | null;
  requestId: string;
}

const ADMIN_KEY_HEADER_RE = /^Bearer sk_admin_[a-f0-9]{32}$/;
const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9._:-]{8,128}$/;
const APPROVAL_TTL_MS = 86_400_000;
const IDEMPOTENCY_TTL_MS = 86_400_000;
const EXECUTION_LEASE_MS = 60_000;

export async function resolveAdminActor(c: AppContext): Promise<AdminActor | null> {
  const requestId = c.res.headers.get("X-Request-Id") ?? crypto.randomUUID();
  const header = c.req.header("authorization");
  const mcp = c.req.path === "/api/admin/mcp";

  if (header === undefined && !mcp) {
    const session = await requireUser(c.req.raw);
    if (!session) return null;
    const profile = adminProfile(session.user.role);
    if (!profile) return null;
    return {
      actorId: session.user.id,
      sessionId: session.session.id,
      keyId: null,
      keyName: null,
      keyExpiresAt: null,
      channel: "session",
      role: session.user.role ?? null,
      profile,
      isFullAdmin: profile === "admin",
      scopes: null,
      requestId,
    };
  }

  if (!header || !ADMIN_KEY_HEADER_RE.test(header)) return null;
  const store = getStore();
  const key = await store.investigations.key(await hashApiKey(header.slice(7)));
  if (!key) return null;
  const user = await store.users.find(key.userId);
  if (
    !user ||
    user.deletionStartedAt !== null ||
    adminProfile(user.role) !== "admin" ||
    (user.banned && (!user.banExpires || user.banExpires.getTime() > Date.now()))
  ) {
    return null;
  }

  deferDataWork(store.investigations.touchKey(key.id).catch(() => {}));

  return {
    actorId: user.id,
    sessionId: null,
    keyId: key.id,
    keyName: key.name,
    keyExpiresAt: key.expiresAt,
    channel: mcp ? "mcp" : "api",
    role: user.role ?? null,
    profile: "admin",
    isFullAdmin: true,
    scopes: key.scopes,
    requestId,
  };
}

export function hasAdminScope(
  actor: AdminActor,
  scope: AdminKeyScope | null,
  capability: Capability | null = null,
): boolean {
  if (capability && !capabilities[capability]) return false;
  if (actor.channel === "session") {
    if (actor.isFullAdmin) return true;
    if (!scope) return false;
    const allowed = operatorReports(actor.role, capabilities);
    return allowed.includes(scope as Report);
  }
  if (!scope || !actor.scopes) return false;
  return actor.scopes.includes(scope);
}

export function canReadPii(actor: AdminActor): boolean {
  if (actor.channel === "session") return actor.isFullAdmin;
  return Boolean(actor.scopes?.includes("pii:read"));
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item === undefined ? null : item)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
}

export async function sha256Hex(str: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export interface AdminMutationResult {
  status: ContentfulStatusCode;
  body: unknown;
  beforeJson?: string | null;
  afterJson?: string | null;
  skipAudit?: boolean;
}

export interface AdminMutationSpec {
  operation: string;
  capability?: Capability | null;
  requiredScope: AdminKeyScope | null;
  riskContext?: { key?: string; credits?: number; maxTotalClaims?: number };
  targetType: string;
  targetId: string;
  reason: string;
  payload: unknown;
  dryRun?: boolean;
  preview?: () => Promise<Record<string, unknown>>;
  execute: (ctx: {
    idempotencyKey: string | null;
    approvalId: string | null;
  }) => Promise<AdminMutationResult>;
  redactForCache?: (body: unknown) => unknown;
  idempotencyKeyOverride?: string | null;
}

function parseJsonSafe(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export interface AdminMutationOutcome {
  status: ContentfulStatusCode;
  body: unknown;
  headers?: Record<string, string>;
}

/**
 * Pure framework-independent mutation executor shared by REST routes and
 * Streamable HTTP MCP callbacks (safe when SSE streams outlive Hono Context).
 */
export async function runAdminMutation(
  actor: AdminActor,
  spec: AdminMutationSpec,
  headerIdempotencyKey?: string | null,
): Promise<AdminMutationOutcome> {
  const store = getStore();
  const cap = spec.capability ?? ADMIN_OPERATIONS[spec.operation]?.capability ?? null;
  if (cap && !capabilities[cap]) {
    return { status: 404, body: { error: "feature unavailable" } };
  }

  const risk = resolveOperationRisk(spec.operation, spec.riskContext);
  if (risk === "human_only" && actor.channel !== "session") {
    await store.investigations
      .audit({
        actorId: actor.actorId,
        keyId: actor.keyId,
        channel: actor.channel,
        operation: spec.operation,
        outcome: "denied",
        requestId: actor.requestId,
        targetType: spec.targetType,
        targetId: spec.targetId,
        reason: spec.reason,
      })
      .catch(() => {});
    return { status: 403, body: { error: "Human session required" } };
  }

  const authorized =
    actor.channel === "session"
      ? actor.isFullAdmin
      : Boolean(spec.requiredScope && actor.scopes?.includes(spec.requiredScope));
  if (!authorized) {
    await store.investigations
      .audit({
        actorId: actor.actorId,
        keyId: actor.keyId,
        channel: actor.channel,
        operation: spec.operation,
        outcome: "denied",
        requestId: actor.requestId,
        targetType: spec.targetType,
        targetId: spec.targetId,
        reason: spec.reason,
      })
      .catch(() => {});
    return { status: 403, body: { error: "Forbidden" } };
  }

  const riskTier = risk === "high_risk_write" ? "L3" : "L2";
  const willRequireApproval = actor.channel !== "session" && risk === "high_risk_write";

  if (spec.dryRun) {
    const preview = spec.preview
      ? await spec.preview()
      : { targetType: spec.targetType, targetId: spec.targetId };
    await store.investigations
      .audit({
        actorId: actor.actorId,
        keyId: actor.keyId,
        channel: actor.channel,
        operation: `${spec.operation}:dry_run`,
        outcome: "ok",
        requestId: actor.requestId,
        targetType: spec.targetType,
        targetId: spec.targetId,
        reason: spec.reason,
      })
      .catch(() => {});
    return {
      status: 200,
      body: {
        dryRun: true,
        operation: spec.operation,
        riskTier,
        willRequireApproval,
        preview,
      },
    };
  }

  const rawIdemKey =
    spec.idempotencyKeyOverride !== undefined ? spec.idempotencyKeyOverride : headerIdempotencyKey;
  let idempotencyKey: string | null = null;
  if (actor.channel !== "session") {
    if (!rawIdemKey || !IDEMPOTENCY_KEY_RE.test(rawIdemKey)) {
      return { status: 400, body: { error: "Valid Idempotency-Key header is required" } };
    }
    idempotencyKey = rawIdemKey;
  } else if (rawIdemKey !== undefined && rawIdemKey !== null && rawIdemKey !== "") {
    if (!IDEMPOTENCY_KEY_RE.test(rawIdemKey)) {
      return { status: 400, body: { error: "Invalid Idempotency-Key header" } };
    }
    idempotencyKey = rawIdemKey;
  }

  const payloadJson = canonicalJson(spec.payload);
  const payloadHash = await sha256Hex(payloadJson);

  let claimedIdemId: string | null = null;
  if (idempotencyKey) {
    const now = Date.now();
    const claim = await store.adminControl.idempotency.claim({
      id: crypto.randomUUID(),
      actorId: actor.actorId,
      operation: spec.operation,
      idempotencyKey,
      payloadHash,
      now,
      expiresAt: now + IDEMPOTENCY_TTL_MS,
    });
    if (!claim.claimed) {
      const existing = claim.existing;
      if (existing.payloadHash !== payloadHash) {
        return {
          status: 409,
          body: {
            error: "Idempotency-Key already used with different payload",
            code: "IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD",
          },
        };
      }
      if (existing.status === "in_progress") {
        return {
          status: 409,
          body: { error: "Request with this Idempotency-Key is currently in progress" },
          headers: { "Retry-After": "1" },
        };
      }
      const status = (existing.responseStatus ??
        (existing.status === "completed" ? 200 : 500)) as ContentfulStatusCode;
      const body = parseJsonSafe(existing.responseJson) ?? {
        error: existing.status === "failed" ? "Request failed" : "OK",
      };
      return { status, body, headers: { "Idempotency-Replayed": "true" } };
    }
    claimedIdemId = claim.id;
  }

  if (willRequireApproval) {
    const now = Date.now();
    const approvalId = crypto.randomUUID();
    const expiresAt = now + APPROVAL_TTL_MS;
    try {
      await store.adminControl.approvals.create(
        {
          id: approvalId,
          operation: spec.operation,
          riskTier: "L3",
          targetType: spec.targetType,
          targetId: spec.targetId,
          payloadJson,
          payloadHash,
          reason: spec.reason,
          requesterId: actor.actorId,
          requesterKeyId: actor.keyId,
          requesterChannel: actor.channel,
          idempotencyKey,
          expiresAt,
          now,
        },
        {
          actorId: actor.actorId,
          keyId: actor.keyId,
          channel: actor.channel,
          operation: `${spec.operation}:request_approval`,
          outcome: "ok",
          requestId: actor.requestId,
          targetType: spec.targetType,
          targetId: spec.targetId,
          reason: spec.reason,
          idempotencyKey,
          approvalId,
        },
      );
      const pendingBody = adminPendingApprovalResponseSchema.parse({
        status: "pending_approval",
        approvalId,
        operation: spec.operation,
        riskTier: "L3",
        expiresAt,
        reviewPath: "/admin/security/approvals",
      });
      if (claimedIdemId) {
        await store.adminControl.idempotency.complete({
          id: claimedIdemId,
          status: "completed",
          responseStatus: 202,
          responseJson: JSON.stringify(pendingBody),
          now: Date.now(),
        });
      }
      return { status: 202, body: pendingBody };
    } catch {
      if (claimedIdemId) {
        await store.adminControl.idempotency.release(claimedIdemId).catch(() => {});
      }
      return { status: 500, body: { error: "Failed to queue approval request" } };
    }
  }

  try {
    const result = await spec.execute({ idempotencyKey, approvalId: null });
    const ok = result.status >= 200 && result.status < 300;
    const cachedBody = ok && spec.redactForCache ? spec.redactForCache(result.body) : result.body;
    if (claimedIdemId) {
      await store.adminControl.idempotency.complete({
        id: claimedIdemId,
        status: ok ? "completed" : "failed",
        responseStatus: result.status,
        responseJson: JSON.stringify(cachedBody),
        now: Date.now(),
      });
    }
    if (!result.skipAudit) {
      await store.investigations
        .audit({
          actorId: actor.actorId,
          keyId: actor.keyId,
          channel: actor.channel,
          operation: spec.operation,
          outcome: ok ? "ok" : "failed",
          requestId: actor.requestId,
          targetType: spec.targetType,
          targetId: spec.targetId,
          reason: spec.reason,
          beforeJson: result.beforeJson ?? null,
          afterJson: result.afterJson ?? null,
          idempotencyKey,
          approvalId: null,
        })
        .catch(() => {});
    }
    return { status: result.status, body: result.body };
  } catch {
    if (claimedIdemId) {
      await store.adminControl.idempotency.release(claimedIdemId).catch(() => {});
    }
    await store.investigations
      .audit({
        actorId: actor.actorId,
        keyId: actor.keyId,
        channel: actor.channel,
        operation: spec.operation,
        outcome: "failed",
        requestId: actor.requestId,
        targetType: spec.targetType,
        targetId: spec.targetId,
        reason: spec.reason,
        idempotencyKey,
        approvalId: null,
      })
      .catch(() => {});
    return { status: 503, body: { error: "Operation temporarily unavailable" } };
  }
}

export async function executeAdminMutation(
  c: AppContext,
  actor: AdminActor,
  spec: AdminMutationSpec,
): Promise<Response> {
  const outcome = await runAdminMutation(actor, spec, c.req.header("idempotency-key"));
  return c.json(outcome.body, outcome.status, outcome.headers);
}

export async function approveAndExecute(
  c: AppContext,
  actor: AdminActor,
  approvalId: string,
  note?: string,
): Promise<Response> {
  if (actor.channel !== "session" || !actor.isFullAdmin || !actor.sessionId) {
    return c.json({ error: "Human session required" }, 403);
  }
  if (c.req.header("origin") !== getEnv().PUBLIC_SITE_URL) {
    return c.json({ error: "Invalid origin" }, 403);
  }

  const store = getStore();
  const reviewNow = Date.now();
  const reviewed = await store.adminControl.approvals.review({
    id: approvalId,
    decision: "approved",
    reviewerId: actor.actorId,
    reviewerSessionId: actor.sessionId,
    note: note ?? null,
    now: reviewNow,
    audit: {
      actorId: actor.actorId,
      keyId: null,
      channel: "session",
      operation: "approvals.approve",
      outcome: "ok",
      requestId: actor.requestId,
      targetType: "approval",
      targetId: approvalId,
      reason: note ?? null,
      approvalId,
    },
  });
  if (!reviewed) {
    return c.json(
      { error: "Approval is unavailable, expired, already reviewed, or cannot be self-approved" },
      409,
    );
  }

  const lease = crypto.randomUUID();
  const claimNow = Date.now();
  const claimed = await store.adminControl.approvals.claimExecution({
    id: approvalId,
    lease,
    leaseUntil: claimNow + EXECUTION_LEASE_MS,
    now: claimNow,
  });
  if (!claimed) {
    return c.json({ error: "Approval execution already claimed" }, 409);
  }

  const deterministicKey = `approval:${claimed.id}`;
  const failExecution = async (errorText: string, status: ContentfulStatusCode = 409) => {
    await store.adminControl.approvals.settleExecution({
      id: claimed.id,
      lease,
      status: "failed",
      resultJson: null,
      errorText,
      now: Date.now(),
      audit: {
        actorId: actor.actorId,
        keyId: null,
        channel: "session",
        operation: `${claimed.operation}:execute`,
        outcome: "failed",
        requestId: actor.requestId,
        targetType: claimed.targetType,
        targetId: claimed.targetId,
        reason: claimed.reason,
        idempotencyKey: deterministicKey,
        approvalId: claimed.id,
      },
    });
    const updated = await store.adminControl.approvals.find(claimed.id);
    return c.json({ error: errorText, approval: updated ?? claimed }, status);
  };

  if ((await sha256Hex(claimed.payloadJson)) !== claimed.payloadHash) {
    return failExecution("Approval payload integrity check failed", 409);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(claimed.payloadJson);
  } catch {
    return failExecution("Approval payload is malformed", 409);
  }

  try {
    let liveResult: Record<string, unknown>;
    let storedResult: unknown;

    switch (claimed.operation) {
      case "credits.adjust": {
        if (!capabilities.credits) return failExecution("Credits feature unavailable", 404);
        const parsed = adminCreditAdjustSchema.safeParse(payload);
        if (!parsed.success) return failExecution("Invalid credit adjustment payload", 400);
        const expiresAt =
          parsed.data.expiresInDays != null
            ? Date.now() + parsed.data.expiresInDays * 86_400_000
            : null;
        const adjusted = await store.adminControl.adjustCredits({
          targetUserId: parsed.data.userId,
          delta: parsed.data.delta,
          sourceKey: deterministicKey,
          expiresAt,
          allowDebt: parsed.data.allowDebt,
          now: Date.now(),
          audit: {
            actorId: actor.actorId,
            keyId: null,
            channel: "session",
            operation: "credits.adjust",
            outcome: "ok",
            requestId: actor.requestId,
            targetType: "user",
            targetId: parsed.data.userId,
            reason: parsed.data.reason,
            idempotencyKey: deterministicKey,
            approvalId: claimed.id,
          },
        });
        if (!adjusted.ok) {
          return failExecution(
            adjusted.reason === "user_not_found" ? "User not found" : "Insufficient credits",
            adjusted.reason === "user_not_found" ? 404 : 409,
          );
        }
        liveResult = adminCreditAdjustResultSchema.parse({
          ok: true,
          userId: parsed.data.userId,
          delta: parsed.data.delta,
          ledgerId: adjusted.ledgerId,
          balanceAfter: adjusted.balanceAfter,
          debtAfter: adjusted.debtAfter,
          expiresAt,
        });
        storedResult = liveResult;
        break;
      }

      case "users.ban":
      case "users.unban":
      case "users.revoke-sessions": {
        const parsed = adminUserActionSchema.safeParse(payload);
        if (!parsed.success || parsed.data.action === "set-role") {
          return failExecution("Invalid user action payload", 400);
        }
        const changed = await store.admin.act(
          actor.actorId,
          actor.sessionId,
          claimed.targetId,
          parsed.data,
        );
        if (!changed) {
          return failExecution("Account unavailable or protected", 409);
        }
        liveResult = { ok: true, userId: claimed.targetId, action: parsed.data.action };
        storedResult = liveResult;
        break;
      }

      case "settings.update": {
        const keyParsed = appSettingKeySchema.safeParse(claimed.targetId);
        if (!keyParsed.success || !payload || typeof payload !== "object") {
          return failExecution("Invalid setting payload", 400);
        }
        const raw = payload as { value?: unknown; expectedVersion?: number };
        const valueParsed = appSettingSchemas[keyParsed.data].safeParse(raw.value);
        if (!valueParsed.success) {
          return failExecution("Invalid setting value", 400);
        }
        const upserted = await store.adminControl.settings.upsert({
          key: keyParsed.data,
          valueJson: JSON.stringify(valueParsed.data),
          description: appSettingDefaults[keyParsed.data].description,
          expectedVersion: raw.expectedVersion,
          updatedBy: actor.actorId,
          now: Date.now(),
          audit: {
            actorId: actor.actorId,
            keyId: null,
            channel: "session",
            operation: "settings.update",
            outcome: "ok",
            requestId: actor.requestId,
            targetType: "setting",
            targetId: keyParsed.data,
            reason: claimed.reason,
            idempotencyKey: deterministicKey,
            approvalId: claimed.id,
          },
        });
        if (!upserted.ok) {
          return failExecution("Setting version conflict", 409);
        }
        liveResult = { ok: true, setting: upserted.record };
        storedResult = liveResult;
        break;
      }

      case "redemptions.create": {
        if (!capabilities.credits) return failExecution("Credits feature unavailable", 404);
        const parsed = adminCreateRedemptionCodeSchema.safeParse(payload);
        if (!parsed.success) return failExecution("Invalid redemption code payload", 400);
        const rawCode = generateRedemptionCode();
        const codeHash = await hashApiKey(normalizeRedemptionCode(rawCode));
        const expiresAt =
          parsed.data.expiresInDays != null
            ? Date.now() + parsed.data.expiresInDays * 86_400_000
            : null;
        const record = await store.redemptions.createCode({
          id: crypto.randomUUID(),
          name: parsed.data.name,
          codeHash,
          credits: parsed.data.credits,
          maxTotalClaims: parsed.data.maxTotalClaims,
          maxPerUser: parsed.data.maxPerUser,
          lotTtlDays: parsed.data.lotTtlDays ?? null,
          expiresAt,
          createdBy: actor.actorId,
        });
        const publicRecord = adminRedemptionCodeSchema.parse(record);
        liveResult = { code: rawCode, record: publicRecord };
        // Never persist the raw redemption code in approval result_json.
        storedResult = { record: publicRecord, codeRedacted: true };
        break;
      }

      default:
        return failExecution(`Unsupported approval operation: ${claimed.operation}`, 400);
    }

    await store.adminControl.approvals.settleExecution({
      id: claimed.id,
      lease,
      status: "executed",
      resultJson: JSON.stringify(storedResult),
      errorText: null,
      now: Date.now(),
      audit: {
        actorId: actor.actorId,
        keyId: null,
        channel: "session",
        operation: `${claimed.operation}:execute`,
        outcome: "ok",
        requestId: actor.requestId,
        targetType: claimed.targetType,
        targetId: claimed.targetId,
        reason: claimed.reason,
        afterJson: JSON.stringify(storedResult),
        idempotencyKey: deterministicKey,
        approvalId: claimed.id,
      },
    });

    const updated = await store.adminControl.approvals.find(claimed.id);
    return c.json({ ok: true, approval: updated ?? claimed, result: liveResult }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Execution failed";
    return failExecution(message, 500);
  }
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  let text = String(value);
  if (FORMULA_PREFIX_RE.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function formatCsv(rows: Record<string, string | number | null>[]): string {
  if (rows.length === 0) return "";
  const columns: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        columns.push(key);
      }
    }
  }
  const header = columns.map((col) => escapeCsvCell(col)).join(",");
  const lines = rows.map((row) => columns.map((col) => escapeCsvCell(row[col])).join(","));
  return [header, ...lines].join("\r\n");
}
