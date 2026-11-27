import { deferDataWork } from "../data/context";
import {
  anonymousId,
  campaignId,
  CONSENT_AGE_MS,
  growthProperties,
  growthUuid,
  posthogOrigin,
  type GrowthEvent,
  type GrowthFields,
} from "@sextant/analytics";
import { getEnv } from "../env";
import { getStore } from "../data";
import type { Env } from "../env";

export function growthConfig(env: Env) {
  if (env.POSTHOG_ENABLED !== "true") return null;
  if (!/^phc_[a-zA-Z0-9_-]{8,200}$/.test(env.POSTHOG_PROJECT_TOKEN ?? ""))
    throw new Error("Invalid PostHog project token");
  let origin = posthogOrigin(env.POSTHOG_HOST || "https://us.i.posthog.com");
  if (env.POSTHOG_TEST_BASE_URL) {
    const url = new URL(env.POSTHOG_TEST_BASE_URL);
    if (
      env.APP_ENV !== "test" ||
      url.protocol !== "http:" ||
      !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      throw new Error("Invalid test analytics receiver");
    origin = url.origin;
  }
  return { origin, token: env.POSTHOG_PROJECT_TOKEN! };
}

/** Best effort with two bounded attempts; not a financial outbox. Never throws. */
export async function recordGrowth(
  userId: string,
  event: GrowthEvent,
  key: string,
  fields: GrowthFields = {},
  timestamp = Date.now(),
) {
  try {
    const config = growthConfig(getEnv());
    if (!config) return;
    const preference = await getStore().analytics.preference(userId);
    if (!preference?.granted || Date.now() - preference.updatedAt > CONSENT_AGE_MS) return;
    const uuid = await growthUuid(key);
    if (!(await getStore().analytics.claimEvent(userId, uuid))) return;
    const payload = {
      api_key: config.token,
      event,
      distinct_id: `user:${userId}`,
      uuid,
      timestamp: new Date(timestamp).toISOString(),
      properties: {
        ...growthProperties({ ...fields, campaign: preference.campaign ?? undefined }),
        $insert_id: uuid,
        $process_person_profile: true,
      },
    };
    for (let attempt = 0; attempt < 2; attempt++) {
      // Recheck revocation before each delivery attempt.
      if (!(await getStore().analytics.preference(userId))?.granted) return;
      try {
        const response = await fetch(`${config.origin}/i/v0/e/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(2000),
          redirect: "manual",
        });
        if (response.ok) return;
        console.warn(
          JSON.stringify({ event: "growth_receiver_rejected", status: response.status }),
        );
        if (response.status < 500 && response.status !== 429) break;
      } catch (error) {
        console.warn(
          JSON.stringify({
            event: "growth_request_failed",
            kind: error instanceof Error ? error.name : "unknown",
          }),
        );
        /* Retry once with the same UUID and timestamp. */
      }
    }
    console.warn(JSON.stringify({ event: "growth_delivery_failed", name: event }));
  } catch {
    console.warn(JSON.stringify({ event: "growth_unavailable" }));
  }
}

export function consentFromCookie(cookie: string | null) {
  try {
    const raw = cookie
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith("sextant_growth="))
      ?.slice(15);
    if (!raw || raw.length > 1500) return null;
    const value = JSON.parse(decodeURIComponent(raw));
    if (
      value.granted !== true ||
      !anonymousId(value.id) ||
      !Number.isFinite(value.at) ||
      value.at > Date.now() ||
      Date.now() - value.at > CONSENT_AGE_MS
    )
      return null;
    return { id: value.id as string, campaign: campaignId(value.campaign) };
  } catch {
    return null;
  }
}

export async function recordSignup(userId: string, cookie: string | null) {
  const timestamp = Date.now();
  try {
    if (!growthConfig(getEnv())) return;
    const consent = consentFromCookie(cookie);
    if (!consent) return;
    await getStore().analytics.setPreference(userId, true, consent.campaign);
    deferDataWork(
      (async () => {
        await recordGrowth(
          userId,
          "$identify",
          `identify:${userId}:${consent.id}`,
          {
            anonymous_id: consent.id,
          },
          timestamp,
        );
        // Use business occurrence time even if identity delivery is slow or retried.
        await recordGrowth(userId, "user.signed_up", `signup:${userId}`, {}, timestamp);
      })(),
    );
  } catch {
    console.warn(JSON.stringify({ event: "growth_signup_unavailable" }));
  }
}

/** Call only after a useful result has been successfully committed. */
export async function recordProductSuccess(userId: string, resultId: string) {
  try {
    if (!growthConfig(getEnv())) return;
    if (await getStore().analytics.activate(userId, Date.now()))
      await recordGrowth(userId, "product.activated", `activation:${userId}`, {
        product: campaignId(resultId) ?? undefined,
      });
  } catch {
    console.warn(JSON.stringify({ event: "growth_activation_unavailable" }));
  }
}
