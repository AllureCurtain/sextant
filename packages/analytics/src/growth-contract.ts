export const GROWTH_VERSION = 1;
export const CONSENT_AGE_MS = 180 * 24 * 60 * 60 * 1000;
export type GrowthEvent =
  | "$pageview"
  | "$identify"
  | "template.source_opened"
  | "template.setup_opened"
  | "product.entered"
  | "user.signed_up"
  | "product.activated"
  | "checkout.started"
  | "payment.succeeded";
export type GrowthFields = {
  path?: string;
  site_origin?: string;
  surface?: "content" | "product";
  campaign?: string;
  amount_cents?: number;
  currency?: string;
  product?: string;
  anonymous_id?: string;
};
export const campaignId = (value: unknown): string | null =>
  typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 100
    ? value
    : null;
export const anonymousId = (value: unknown): string | null =>
  typeof value === "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)
    ? value
    : null;
export function posthogOrigin(value: string) {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  )
    throw new Error("Invalid PostHog HTTPS origin");
  return url.origin;
}
export function growthProperties(fields: GrowthFields) {
  const result: Record<string, string | number | boolean> = {
    contract_version: GROWTH_VERSION,
    $geoip_disable: true,
  };
  if (fields.site_origin) {
    try {
      const origin = new URL(fields.site_origin);
      if (/^https?:$/.test(origin.protocol) && origin.origin === fields.site_origin)
        result.site_origin = origin.origin;
    } catch {
      // Ignore malformed origins instead of forwarding arbitrary URLs.
    }
  }
  if (fields.surface === "content" || fields.surface === "product") result.surface = fields.surface;
  if (campaignId(fields.campaign)) result.campaign = fields.campaign!;
  if (fields.path && /^\/(?!\/)[a-zA-Z0-9/_-]*$/.test(fields.path) && fields.path.length <= 200)
    result.path = fields.path;
  if (Number.isSafeInteger(fields.amount_cents) && fields.amount_cents! >= 0)
    result.amount_cents = fields.amount_cents!;
  if (fields.currency && /^[a-zA-Z]{3}$/.test(fields.currency))
    result.currency = fields.currency.toUpperCase();
  if (campaignId(fields.product)) result.product = fields.product!;
  if (anonymousId(fields.anonymous_id)) result.$anon_distinct_id = fields.anonymous_id!;
  return result;
}
export async function growthUuid(key: string) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`sextant-growth-v1:${key}`)),
  );
  bytes[6] = (bytes[6] & 15) | 80;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
