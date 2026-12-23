import { adminProfile } from "../lib/admin-contract";
import { capabilities } from "@sextant/site-config";
import type { Context, Hono } from "hono";
import { getAnalytics } from "./analytics";
import { getAuth } from "./auth";
import { getStore } from "./data";
import { deferDataWork } from "./data/context";
import type { Env } from "./env";
import { rateLimit } from "./rate-limit";

export type AppBindings = { Bindings: Env };
export type AppContext = Context<AppBindings>;
export type ApiApp = Hono<AppBindings>;

export async function limitOrReply(c: Context, key: string, limit: number) {
  const result = await rateLimit(key, limit);
  if (result === null) return null;
  return c.json(
    { error: result.status === 429 ? "rate limit exceeded" : "service temporarily unavailable" },
    result.status,
    { "Retry-After": String(result.retryAfter) },
  );
}

export async function requireUser(request: Request) {
  const auth = getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return null;
  const user = await getStore().users.find(session.user.id);
  if (
    !user ||
    user.deletionStartedAt !== null ||
    (user.banned && (!user.banExpires || user.banExpires.getTime() > Date.now()))
  )
    return null;
  return { ...session, user: { ...session.user, role: user.role } };
}

export function isAdmin(session: Awaited<ReturnType<typeof requireUser>>): boolean {
  if (!session) return false;
  const role = (session.user as { role?: string | null }).role ?? "";
  return adminProfile(role) === "admin";
}

/**
 * Insert an in-app notification for a user. Fire-and-forget safe: callers may
 * `void` the promise — failures are logged, never surfaced to the request.
 */
async function notify(
  userId: string,
  type: "info" | "success" | "warning" | "billing" | "system",
  title: string,
  body?: string,
) {
  await getStore().notifications.create({
    id: crypto.randomUUID(),
    userId,
    type,
    title,
    body: body ?? null,
  });
}

/** Fire-and-forget wrapper — notification writes never fail the request. */
export function notifyLater(
  userId: string,
  type: "info" | "success" | "warning" | "billing" | "system",
  title: string,
  body?: string,
) {
  deferDataWork(
    notify(userId, type, title, body).catch(() => console.error("notification insert failed")),
  );
}

/**
 * Fire-and-forget analytics event — resolves the provider once per call and
 * never throws into the request path.
 */
export function track(
  name: string,
  opts?: { userId?: string; props?: Record<string, string | number | boolean | undefined> },
) {
  Promise.resolve(
    getAnalytics().trackEvent({ name, userId: opts?.userId, props: opts?.props }),
  ).catch((err) => console.error("[analytics] trackEvent failed", err));
}

// Keys look like `sk_live_` + 32 hex chars. Only the SHA-256 hash is stored;
// the raw key is returned exactly once at creation.
const API_KEY_PREFIX = "sk_live_";

export async function hashApiKey(raw: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function generateApiKey(prefix: "sk_live_" | "sk_admin_" = API_KEY_PREFIX): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return prefix + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Verify `Authorization: Bearer sk_live_…`. Returns the owning user id, or null
 * when the header is missing/malformed, the key is unknown, or it was revoked.
 * A valid lookup also bumps `lastUsedAt`.
 */
export async function verifyApiKey(request: Request): Promise<string | null> {
  if (!capabilities.apiKeys) return null;
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const raw = header.slice("Bearer ".length).trim();
  if (!raw.startsWith(API_KEY_PREFIX)) return null;

  const store = getStore();
  const row = await store.keys.findByHash(await hashApiKey(raw));
  if (!row || row.revokedAt) return null;
  const owner = await store.users.find(row.userId);
  if (
    !owner ||
    owner.deletionStartedAt !== null ||
    (owner.banned && (!owner.banExpires || owner.banExpires.getTime() > Date.now()))
  )
    return null;

  await store.keys.touch(row.id);
  return row.userId;
}

export type AuthenticatedActor = {
  userId: string;
  authType: "session" | "api_key";
};

/**
 * Unified caller authenticator for product & custom business APIs.
 *
 * - Pass `{ allowApiKey: true }` on programmatic workload endpoints (AI tasks,
 *   streaming chat, entitlement checks, custom domain APIs) so callers can use
 *   either browser session cookies or `Authorization: Bearer sk_live_…`.
 * - Keep sensitive account, billing-portal, API-key minting, and admin routes
 *   on `requireUser()` (session-only) so a leaked API key cannot mint new keys
 *   or alter account ownership.
 */
export async function requireActor(
  request: Request,
  options: { allowApiKey?: boolean } = {},
): Promise<AuthenticatedActor | null> {
  if (options.allowApiKey && request.headers.get("authorization")?.startsWith("Bearer ")) {
    const keyOwnerId = await verifyApiKey(request);
    return keyOwnerId ? { userId: keyOwnerId, authType: "api_key" } : null;
  }
  const session = await requireUser(request);
  return session ? { userId: session.user.id, authType: "session" } : null;
}
