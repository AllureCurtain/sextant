import { describe, expect, it } from "vitest";
import {
  analyticsReferrer,
  analyticsUrl,
  browserAnalyticsConfig,
  cloudflareWebAnalytics,
} from "./index";

const token = "a".repeat(32);
const options = { production: true };

describe("browser analytics configuration", () => {
  it("is off by default, during development and when presentation is disabled", () => {
    expect(browserAnalyticsConfig({}, "VITE", options)).toEqual({ provider: "none" });
    const env = { PUBLIC_CF_ANALYTICS_TOKEN: token };
    expect(browserAnalyticsConfig(env, "PUBLIC", { production: false })).toEqual({
      provider: "none",
    });
    expect(browserAnalyticsConfig(env, "PUBLIC", { production: true, enabled: false })).toEqual({
      provider: "none",
    });
    expect(
      browserAnalyticsConfig(
        { ...env, PUBLIC_BROWSER_ANALYTICS_PROVIDER: "none" },
        "PUBLIC",
        options,
      ),
    ).toEqual({ provider: "none" });
    expect(browserAnalyticsConfig(env, "PUBLIC", options)).toEqual({
      provider: "cloudflare",
      token,
    });
  });

  it("accepts independent public configuration and explicit local test opt-in", () => {
    const env = {
      PUBLIC_BROWSER_ANALYTICS_PROVIDER: "clarity",
      PUBLIC_CLARITY_PROJECT_ID: "abc123",
      VITE_BROWSER_ANALYTICS_PROVIDER: "google",
      VITE_GA_MEASUREMENT_ID: "G-ABC123",
      VITE_ANALYTICS_IN_DEVELOPMENT: "true",
    };
    expect(browserAnalyticsConfig(env, "PUBLIC", options)).toEqual({
      provider: "clarity",
      projectId: "abc123",
    });
    expect(browserAnalyticsConfig(env, "VITE", { production: false })).toEqual({
      provider: "google",
      measurementId: "G-ABC123",
    });
    expect(browserAnalyticsConfig({ VITE_CF_ANALYTICS_TOKEN: token }, "VITE", options)).toEqual({
      provider: "none",
    });
  });

  it.each([
    ["cloudflare", "CF_ANALYTICS_TOKEN", "' onload='alert(1)"],
    ["google", "GA_MEASUREMENT_ID", "G-INVALID&script=evil"],
    ["clarity", "CLARITY_PROJECT_ID", "../../evil"],
    ["umami", "UMAMI_WEBSITE_ID", "invalid"],
    ["plausible", "PLAUSIBLE_SCRIPT_URL", "http://example.test/script.js"],
    ["plausible", "PLAUSIBLE_SCRIPT_URL", "https://user:secret@example.test/script.js"],
    ["plausible", "PLAUSIBLE_SCRIPT_URL", "https://example.test/script.js?secret=x"],
    ["plausible", "PLAUSIBLE_SCRIPT_URL", "javascript:alert(1)"],
    ["unknown", "IGNORED", ""],
  ])("rejects invalid %s configuration", (provider, key, value) => {
    expect(() =>
      browserAnalyticsConfig(
        { VITE_BROWSER_ANALYTICS_PROVIDER: provider, [`VITE_${key}`]: value },
        "VITE",
        options,
      ),
    ).toThrow();
  });

  it("accepts HTTPS self-hosted script paths and validates Umami's required ID", () => {
    expect(
      browserAnalyticsConfig(
        {
          PUBLIC_BROWSER_ANALYTICS_PROVIDER: "umami",
          PUBLIC_UMAMI_WEBSITE_ID: "00000000-0000-4000-8000-000000000001",
          PUBLIC_UMAMI_SCRIPT_URL: "https://stats.example.test/custom/script.js",
        },
        "PUBLIC",
        options,
      ),
    ).toMatchObject({
      provider: "umami",
      scriptUrl: "https://stats.example.test/custom/script.js",
    });
  });

  it("strips query, hash, credentials and unsafe referrers", () => {
    expect(analyticsUrl("https://name:password@example.test/reset?token=secret#private")).toBe(
      "https://example.test/reset",
    );
    expect(analyticsReferrer("https://example.test/a?email=person#token")).toBe(
      "https://example.test",
    );
    expect(analyticsUrl("javascript:alert(1)")).toBe("");
    expect(analyticsReferrer("not a url")).toBe("");
  });

  it("produces valid Cloudflare SPA JSON and rejects attribute injection", () => {
    const snippet = cloudflareWebAnalytics({ token, spa: true });
    const json = snippet.match(/data-cf-beacon='([^']+)'/)?.[1];
    expect(JSON.parse(json!)).toEqual({ token, spa: true });
    expect(cloudflareWebAnalytics({ token: "" })).toBe("");
    expect(() => cloudflareWebAnalytics({ token: "'><script>evil()</script>" })).toThrow();
  });
});
