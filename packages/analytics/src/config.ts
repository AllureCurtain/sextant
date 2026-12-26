import { posthogOrigin } from "./growth-contract";
export type BrowserAnalyticsConfig =
  | { provider: "none" }
  | {
      provider: "posthog";
      token: string;
      host: string;
      surface: "content" | "product";
      handoffOrigin?: string;
    }
  | { provider: "cloudflare"; token: string }
  | { provider: "google"; measurementId: string }
  | { provider: "umami"; websiteId: string; scriptUrl: string }
  | { provider: "plausible"; scriptUrl: string }
  | { provider: "clarity"; projectId: string };

export function publicId(value: string, pattern: RegExp, name: string): string {
  if (!pattern.test(value)) throw new Error(`Invalid browser analytics ${name}`);
  return value;
}

function scriptUrl(value: string, name: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`Invalid browser analytics ${name}: expected an HTTPS script URL`);
  }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new Error(
      `Invalid browser analytics ${name}: use HTTPS without credentials, query or hash`,
    );
  }
  return url.href;
}

/** Public build-time values only. Worker secrets never enter this configuration. */
export function browserAnalyticsConfig(
  env: Record<string, unknown>,
  prefix: "PUBLIC" | "VITE",
  { production, enabled = true }: { production: boolean; enabled?: boolean },
): BrowserAnalyticsConfig {
  const value = (key: string) => {
    const raw = env[`${prefix}_${key}`];
    if (typeof raw === "string") return raw.trim();
    if (typeof raw === "number" || typeof raw === "boolean") return String(raw).trim();
    return "";
  };
  if (!enabled || (!production && value("ANALYTICS_IN_DEVELOPMENT") !== "true")) {
    return { provider: "none" };
  }
  // Preserve the original content-site token opt-in. Explicit "none" overrides it.
  const provider =
    value("BROWSER_ANALYTICS_PROVIDER") ||
    (prefix === "PUBLIC" && value("CF_ANALYTICS_TOKEN") ? "cloudflare" : "none");
  switch (provider) {
    case "none":
      return { provider };
    case "posthog":
      return {
        provider,
        token: publicId(
          value("POSTHOG_PROJECT_TOKEN"),
          /^phc_[a-zA-Z0-9_-]{8,200}$/,
          "PostHog project token",
        ),
        host: posthogOrigin(value("POSTHOG_HOST") || "https://us.i.posthog.com"),
        surface: prefix === "PUBLIC" ? "content" : "product",
        ...(prefix === "PUBLIC" && value("POSTHOG_HANDOFF_ORIGIN")
          ? { handoffOrigin: posthogOrigin(value("POSTHOG_HANDOFF_ORIGIN")) }
          : {}),
      };
    case "cloudflare":
      return {
        provider,
        token: publicId(value("CF_ANALYTICS_TOKEN"), /^[a-f0-9]{32}$/i, "Cloudflare token"),
      };
    case "google":
      return {
        provider,
        measurementId: publicId(
          value("GA_MEASUREMENT_ID"),
          /^G-[A-Z0-9]{4,32}$/,
          "Google measurement ID",
        ),
      };
    case "umami":
      return {
        provider,
        websiteId: publicId(
          value("UMAMI_WEBSITE_ID"),
          /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i,
          "Umami website ID",
        ),
        scriptUrl: scriptUrl(
          value("UMAMI_SCRIPT_URL") || "https://cloud.umami.is/script.js",
          "Umami script URL",
        ),
      };
    case "plausible":
      return {
        provider,
        scriptUrl: scriptUrl(value("PLAUSIBLE_SCRIPT_URL"), "Plausible site-specific script URL"),
      };
    case "clarity":
      return {
        provider,
        projectId: publicId(value("CLARITY_PROJECT_ID"), /^[a-z0-9]{4,32}$/, "Clarity project ID"),
      };
    default:
      throw new Error("Unknown browser analytics provider");
  }
}

/** Never include URL credentials, query strings, or fragments in authored events. */
export function analyticsUrl(value: string): string {
  try {
    const url = new URL(value);
    return /^(https?):$/.test(url.protocol) ? `${url.origin}${url.pathname}` : "";
  } catch {
    return "";
  }
}

export function analyticsReferrer(value: string): string {
  try {
    return new URL(analyticsUrl(value)).origin;
  } catch {
    return "";
  }
}
