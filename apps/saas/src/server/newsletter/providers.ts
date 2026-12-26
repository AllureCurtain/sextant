import { z } from "zod";

export class NewsletterError extends Error {
  permanent: boolean;
  code: string;

  constructor(permanent = false, code = "provider_unavailable") {
    super("Newsletter synchronization unavailable");
    this.permanent = permanent;
    this.code = code;
  }
}
export interface NewsletterConfig {
  provider: "local" | "resend" | "beehiiv";
  target: string;
  apiKey?: string;
  publicationId?: string;
}
export interface NewsletterEnvironment {
  NEWSLETTER_PROVIDER?: string;
  NEWSLETTER_RESEND_API_KEY?: string;
  BEEHIIV_API_KEY?: string;
  BEEHIIV_PUBLICATION_ID?: string;
}
export async function newsletterConfig(env: NewsletterEnvironment): Promise<NewsletterConfig> {
  const provider = env.NEWSLETTER_PROVIDER || "local";
  if (provider === "local") return { provider, target: "local" };
  if (provider !== "resend" && provider !== "beehiiv")
    throw new NewsletterError(true, "configuration_unavailable");
  const apiKey = provider === "resend" ? env.NEWSLETTER_RESEND_API_KEY : env.BEEHIIV_API_KEY;
  const publicationId = provider === "beehiiv" ? env.BEEHIIV_PUBLICATION_ID : undefined;
  if (!apiKey || (provider === "beehiiv" && !/^pub_[a-f0-9-]{36}$/.test(publicationId ?? "")))
    throw new NewsletterError(true, "configuration_unavailable");
  // Pin pending work to its configured destination. Credential rotation requires
  // reconciliation; a new key must not silently redirect an old unsubscribe.
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(apiKey));
  const digest = Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
  return {
    provider,
    apiKey,
    publicationId,
    target: `${provider}:${publicationId ?? "contacts"}:${digest}`,
  };
}

/** Absolute desired state; no broadcasts, owner notification or dynamic HTML. */
export async function synchronizeNewsletter(
  config: NewsletterConfig,
  email: string,
  subscribed: boolean,
  fetcher = fetch,
): Promise<string> {
  if (config.provider === "local") return "saved";
  const request = async (url: string, method: string, body?: unknown) => {
    try {
      return await fetcher(url, {
        method,
        redirect: "manual",
        signal: AbortSignal.timeout(10000),
        headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      // An interrupted call can still be executing remotely. Stop for explicit
      // reconciliation rather than race a newer intent against an unknown write.
      throw new NewsletterError(true, "network_interrupted");
    }
  };
  const requireSuccess = (response: Response) => {
    if (!response.ok)
      throw new NewsletterError(
        response.status >= 400 &&
          response.status < 500 &&
          response.status !== 429 &&
          response.status !== 409,
        `provider_http_${response.status}`,
      );
  };
  if (config.provider === "resend") {
    const response = await request(
      `https://api.resend.com/contacts/${encodeURIComponent(email)}`,
      "PATCH",
      { unsubscribed: !subscribed },
    );
    if (response.status === 404) {
      if (!subscribed) return "unsubscribed";
      const created = await request("https://api.resend.com/contacts", "POST", {
        email,
        unsubscribed: false,
      });
      requireSuccess(created);
      if (
        !z.object({ id: z.string().min(1) }).safeParse(await created.json().catch(() => null))
          .success
      )
        throw new NewsletterError();
    } else {
      requireSuccess(response);
      if (
        !z.object({ id: z.string().min(1) }).safeParse(await response.json().catch(() => null))
          .success
      )
        throw new NewsletterError();
    }
    return subscribed ? "active" : "unsubscribed";
  }
  const base = `https://api.beehiiv.com/v2/publications/${config.publicationId}/subscriptions`;
  if (subscribed) {
    const response = await request(base, "POST", {
      email,
      reactivate_existing: true,
      send_welcome_email: false,
    });
    requireSuccess(response);
    const result = z
      .object({
        data: z.object({
          id: z.string().min(1),
          status: z.enum([
            "validating",
            "pending",
            "active",
            "inactive",
            "invalid",
            "needs_attention",
            "paused",
            "unset",
          ]),
        }),
      })
      .safeParse(await response.json().catch(() => null));
    if (!result.success) throw new NewsletterError();
    if (["inactive", "invalid", "paused", "unset"].includes(result.data.data.status))
      throw new NewsletterError(true);
    return result.data.data.status;
  }
  const found = await request(`${base}/by_email/${encodeURIComponent(email)}`, "GET");
  if (found.status === 404) return "unsubscribed";
  requireSuccess(found);
  const result = z
    .object({ data: z.object({ id: z.string().regex(/^sub_[a-f0-9-]{36}$/) }) })
    .safeParse(await found.json().catch(() => null));
  if (!result.success) throw new NewsletterError();
  const response = await request(`${base}/${result.data.data.id}`, "PUT", { unsubscribe: true });
  requireSuccess(response);
  const updated = z
    .object({ data: z.object({ status: z.literal("inactive") }) })
    .safeParse(await response.json().catch(() => null));
  if (!updated.success) throw new NewsletterError();
  return "unsubscribed";
}
