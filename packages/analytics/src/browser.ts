import { startPosthog, type GrowthController } from "./posthog-browser";
import { analyticsReferrer, analyticsUrl, type BrowserAnalyticsConfig } from "./config";

type Command = (...args: unknown[]) => void;
type Plausible = Command & {
  q?: unknown[][];
  o?: Record<string, unknown>;
  init?: (options: Record<string, unknown>) => void;
};
type Controller = { pageview: (url: string) => void; account?: GrowthController["account"] };
type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: Command;
  plausible?: Plausible;
  clarity?: Command & { q?: unknown[][] };
  umami?: { track: (payload: Record<string, string>) => unknown };
  __sextantBrowserAnalytics?: { key: string; controller: Controller };
};

/** One provider per document. Calling again after a React remount is harmless. */
export function startBrowserAnalytics(config: BrowserAnalyticsConfig): Controller {
  if (typeof window === "undefined" || config.provider === "none") {
    return { pageview() {} };
  }
  if (config.provider === "posthog") return startPosthog(config);
  const win = window as AnalyticsWindow;
  const key = JSON.stringify(config);
  if (win.__sextantBrowserAnalytics) {
    if (win.__sextantBrowserAnalytics.key !== key) {
      throw new Error("Browser analytics configuration changed; reload the document");
    }
    return win.__sextantBrowserAnalytics.controller;
  }
  const script = document.createElement("script");
  script.async = true;
  script.referrerPolicy = "no-referrer";
  script.dataset.sextantAnalytics = config.provider;
  let ready = false;
  let failed = false;
  let last = "";
  let previous = analyticsReferrer(document.referrer);
  const pending: Array<{ url: string; referrer: string }> = [];

  const send = ({ url, referrer }: { url: string; referrer: string }) => {
    try {
      if (config.provider === "google") {
        const fields = {
          page_location: url,
          page_referrer: referrer,
          page_title: new URL(url).pathname,
        };
        win.gtag?.("set", fields);
        win.gtag?.("event", "page_view", { ...fields, send_to: config.measurementId });
      } else if (config.provider === "umami") {
        // Explicit payload excludes default title, URL, referrer and user/session data.
        const result = win.umami?.track({
          website: config.websiteId,
          url: new URL(url).pathname,
          hostname: new URL(url).hostname,
          referrer,
        });
        void Promise.resolve(result).catch(() => {});
      } else if (config.provider === "plausible") {
        win.plausible?.("pageview", { url });
      }
    } catch {
      // A blocked provider must never break application navigation.
    }
  };
  const controller: Controller = {
    pageview(value) {
      if (config.provider === "cloudflare" || config.provider === "clarity" || failed) return;
      const url = analyticsUrl(value);
      if (!url || url === last) return;
      last = url;
      const event = { url, referrer: previous };
      previous = url;
      if (ready) send(event);
      else {
        if (pending.length === 32) pending.shift();
        pending.push(event);
      }
    },
  };
  win.__sextantBrowserAnalytics = { key, controller };

  switch (config.provider) {
    case "cloudflare":
      script.src = "https://static.cloudflareinsights.com/beacon.min.js";
      script.dataset.cfBeacon = JSON.stringify({ token: config.token, spa: true });
      break;
    case "google": {
      win.dataLayer ??= [];
      win.gtag ??= function () {
        // Google's documented dataLayer command queue uses Arguments objects.
        // eslint-disable-next-line prefer-rest-params
        win.dataLayer!.push(arguments);
      };
      win.gtag("js", new Date());
      win.gtag("config", config.measurementId, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        page_location: analyticsUrl(window.location.href),
        page_referrer: previous,
        page_title: window.location.pathname,
      });
      script.src = `https://www.googletagmanager.com/gtag/js?id=${config.measurementId}`;
      break;
    }
    case "umami":
      script.src = config.scriptUrl;
      script.dataset.websiteId = config.websiteId;
      script.dataset.autoTrack = "false";
      script.dataset.excludeSearch = "true";
      script.dataset.excludeHash = "true";
      break;
    case "plausible": {
      const plausible: Plausible =
        win.plausible ??
        function (...args) {
          (plausible.q ??= []).push(args);
        };
      win.plausible = plausible;
      plausible.init ??= (options) => {
        plausible.o = options;
      };
      plausible.init({
        autoCapturePageviews: false,
        outboundLinks: false,
        fileDownloads: false,
        formSubmissions: false,
        transformRequest: (payload: Record<string, unknown>) => ({
          ...payload,
          u: analyticsUrl(typeof payload.u === "string" ? payload.u : ""),
          r: analyticsReferrer(typeof payload.r === "string" ? payload.r : ""),
        }),
      });
      script.src = config.scriptUrl;
      break;
    }
    case "clarity": {
      const clarity: NonNullable<AnalyticsWindow["clarity"]> =
        win.clarity ??
        function (...args) {
          (clarity.q ??= []).push(args);
        };
      win.clarity = clarity;
      script.src = `https://www.clarity.ms/tag/${config.projectId}`;
      break;
    }
  }
  script.onload = () => {
    ready = true;
    pending.splice(0).forEach(send);
  };
  script.onerror = () => {
    failed = true;
    pending.length = 0;
  };
  document.head.appendChild(script);
  return controller;
}
