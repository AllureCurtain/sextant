export {
  browserAnalyticsConfig,
  analyticsUrl,
  analyticsReferrer,
  type BrowserAnalyticsConfig,
} from "./config";
export { startBrowserAnalytics } from "./browser";
import { publicId } from "./config";

export interface WebAnalyticsOptions {
  token: string;
  spa?: boolean;
}

/** Compatibility helper for consumers using the original Cloudflare snippet. */
export function cloudflareWebAnalytics({ token, spa = false }: WebAnalyticsOptions): string {
  if (!token) return "";
  publicId(token, /^[a-f0-9]{32}$/i, "Cloudflare token");
  return `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='${JSON.stringify({ token, spa })}'></script>`;
}
export {
  campaignId,
  anonymousId,
  growthProperties,
  growthUuid,
  posthogOrigin,
  CONSENT_AGE_MS,
  type GrowthEvent,
  type GrowthFields,
} from "./growth-contract";
