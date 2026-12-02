import {
  anonymousId,
  campaignId,
  CONSENT_AGE_MS,
  growthProperties,
  growthUuid,
  type GrowthEvent,
  type GrowthFields,
} from "./growth-contract";
import { preparedHandoffs, withinClickBudget } from "./prepared-handoff";
import type { BrowserAnalyticsConfig } from "./config";

type Config = Extract<BrowserAnalyticsConfig, { provider: "posthog" }>;
type Preference = {
  granted: boolean;
  id: string;
  at: number;
  owner: string | null;
  campaign: string | null;
};
export type GrowthController = {
  pageview(url: string): void;
  account(userId: string | null): Promise<void>;
};
const KEY = "sextant.analytics.v1";
const COOKIE = "sextant_growth";
type GrowthWindow = Window & { __sextantGrowth?: { key: string; controller: GrowthController } };

/** Minimal Capture API client: no provider SDK, replay, autocapture or default browser properties. */
export function startPosthog(config: Config): GrowthController {
  const win = window as GrowthWindow;
  if (win.__sextantGrowth) {
    if (win.__sextantGrowth.key !== JSON.stringify(config))
      throw new Error("Analytics configuration changed; reload");
    return win.__sextantGrowth.controller;
  }
  let preference: Preference = { granted: false, id: "", at: 0, owner: null, campaign: null };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (
      saved &&
      typeof saved.granted === "boolean" &&
      Number.isFinite(saved.at) &&
      saved.at <= Date.now() &&
      Date.now() - saved.at < CONSENT_AGE_MS
    )
      preference = {
        granted: saved.granted,
        id: anonymousId(saved.id) ?? "",
        at: saved.at,
        owner: typeof saved.owner === "string" ? saved.owner : null,
        campaign: campaignId(saved.campaign),
      };
  } catch {
    /* Storage restrictions leave analytics disabled. */
  }
  let owner = preference.owner;
  let ready = config.surface === "content";
  let last = "";
  let currentPath = "/";
  let generation = 0;
  const prepared = preparedHandoffs(async (id, campaign, signal) => {
    const response = await fetch(`${config.handoffOrigin}/api/analytics/handoff`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      referrerPolicy: "no-referrer",
      body: JSON.stringify({ action: "create", anonymousId: id, campaign }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { token?: unknown };
    return typeof data.token === "string" ? data.token : null;
  });
  function prepareEntries() {
    if (
      config.surface !== "content" ||
      !config.handoffOrigin ||
      !ready ||
      !preference.granted ||
      !preference.id ||
      Date.now() - preference.at >= CONSENT_AGE_MS
    )
      return;
    for (const link of document.querySelectorAll<HTMLAnchorElement>("a[data-product-entry]")) {
      const campaign = campaignId(link.dataset.productEntry);
      if (campaign && new URL(link.href).origin === config.handoffOrigin)
        void prepared.get(preference.id, campaign);
    }
  }
  let promptOpen = !preference.at;
  let message = "";
  const incoming = new URL(location.href);
  let incomingCampaign =
    incoming.searchParams.get("utm_source") === "content" &&
    incoming.searchParams.get("utm_medium") === "guide"
      ? campaignId(incoming.searchParams.get("utm_campaign"))
      : null;
  let handoff = incoming.hash.startsWith("#growth=") ? incoming.hash.slice(8) : null;
  let redemption: ReturnType<typeof request> | undefined;
  if (handoff) history.replaceState(history.state, "", incoming.pathname + incoming.search);
  const panel = document.createElement("aside");
  panel.setAttribute("aria-label", "Analytics preferences");
  panel.dataset.sextantAnalytics = "posthog";
  panel.style.cssText =
    "position:fixed;bottom:12px;left:12px;z-index:60;max-width:min(360px,calc(100vw - 24px));padding:12px;border:1px solid #999;border-radius:8px;background:#fff;color:#222;font:14px/1.5 system-ui;box-shadow:0 2px 8px #0002";

  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(preference));
    } catch {
      /* Current-page opt-in still works. */
    }
    document.cookie = preference.granted
      ? `${COOKIE}=${encodeURIComponent(JSON.stringify({ granted: true, id: preference.id, at: preference.at, campaign: preference.campaign }))}; Path=/; SameSite=Lax; Max-Age=${Math.floor(CONSENT_AGE_MS / 1000)}${location.protocol === "https:" ? "; Secure" : ""}`
      : `${COOKIE}=; Path=/; SameSite=Lax; Max-Age=0`;
  }
  async function request(path: string, body?: unknown) {
    const response = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error("Preference service unavailable");
    return response.json() as Promise<{
      userId: string | null;
      granted: boolean;
      campaign: string | null;
      id: string;
      token: string;
    }>;
  }
  function capture(event: GrowthEvent, fields: GrowthFields = {}, key?: string) {
    if (
      !ready ||
      !preference.granted ||
      !preference.id ||
      Date.now() - preference.at > CONSENT_AGE_MS
    )
      return;
    const revision = generation;
    const distinct = owner ? `user:${owner}` : preference.id;
    void (async () => {
      const uuid = key ? await growthUuid(key) : crypto.randomUUID();
      if (revision !== generation || !preference.granted) return;
      await fetch(`${config.host}/i/v0/e/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        referrerPolicy: "no-referrer",
        keepalive: true,
        signal: AbortSignal.timeout(2000),
        body: JSON.stringify({
          api_key: config.token,
          event,
          distinct_id: distinct,
          uuid,
          timestamp: new Date().toISOString(),
          properties: {
            ...growthProperties({
              ...fields,
              surface: config.surface,
              site_origin: location.origin,
              campaign: preference.campaign ?? undefined,
            }),
            $insert_id: uuid,
            $process_person_profile: Boolean(owner),
          },
        }),
      });
    })().catch(() => {});
  }
  async function importHandoff() {
    if (owner || !preference.granted || config.surface !== "product") return;
    if (handoff) {
      redemption = request("/api/analytics/handoff", { action: "redeem", token: handoff });
      handoff = null;
    }
    if (!redemption) return;
    const revision = generation;
    try {
      const value = await redemption;
      if (revision === generation && preference.granted && anonymousId(value.id)) {
        preference.id = value.id;
        preference.campaign = campaignId(value.campaign);
      }
    } catch {
      /* Ordinary product entry still works without linkage. */
    } finally {
      if (revision === generation) redemption = undefined;
    }
  }

  function pageview() {
    if (!ready || !preference.granted || currentPath === last) return;
    last = currentPath;
    capture("$pageview", { path: currentPath });
  }
  async function choose(granted: boolean) {
    ++generation;
    prepared.clear();
    ready = false;
    last = "";
    if (!granted) {
      redemption = undefined;
      preference = { ...preference, granted: false, id: "", campaign: null, at: Date.now() };
      persist();
    }
    try {
      if (config.surface === "product") {
        const result = await request("/api/analytics/preferences", {
          granted,
          campaign: granted ? (preference.campaign ?? incomingCampaign) : null,
        });
        if (result.userId !== owner) {
          ready = false;
          throw new Error("Account changed. Reload to update preferences.");
        }
      }
      preference = {
        granted,
        id: granted ? preference.id || crypto.randomUUID() : "",
        at: Date.now(),
        owner,
        campaign: granted ? (preference.campaign ?? incomingCampaign) : null,
      };
      const revision = generation;
      await importHandoff();
      if (revision !== generation) return;
      ready = true;
      persist();
      message = "";
      promptOpen = false;
      if (owner && granted)
        capture("$identify", { anonymous_id: preference.id }, `identify:${owner}:${preference.id}`);
      pageview();
      prepareEntries();
    } catch {
      message = "Preference could not be saved. Analytics is paused; please retry.";
      ready = false;
      promptOpen = true;
    }
    render();
  }
  function button(label: string, action: () => void) {
    const node = document.createElement("button");
    node.type = "button";
    node.textContent = label;
    node.style.cssText = "margin:6px 10px 0 0;text-decoration:underline;cursor:pointer";
    node.addEventListener("click", action);
    panel.appendChild(node);
  }
  function render() {
    panel.replaceChildren();
    const text = document.createElement("p");
    text.style.margin = "0";
    text.setAttribute("role", "status");
    text.textContent =
      message ||
      (promptOpen
        ? "Allow product analytics? We measure visits and successful actions. No session replay or form contents."
        : `Product analytics ${preference.granted ? "on" : "off"}.`);
    panel.appendChild(text);
    if (promptOpen) {
      button("Allow analytics", () => void choose(true));
      button("Keep analytics off", () => void choose(false));
    } else
      button("Change preference", () => {
        promptOpen = true;
        render();
      });
  }
  const controller: GrowthController = {
    pageview(value) {
      try {
        const path = new URL(value).pathname;
        currentPath = path.replace(/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/gi, "resource");
      } catch {
        return;
      }
      pageview();
      prepareEntries();
    },
    async account(userId) {
      if (config.surface !== "product") return;
      const revision = ++generation;
      prepared.clear();
      ready = false;
      try {
        const server = await request("/api/analytics/preferences");
        if (revision !== generation || server.userId !== userId) return;
        const previous = owner;
        if (previous !== userId) {
          last = "";
          if (previous) {
            preference = { granted: false, id: "", at: 0, owner: userId, campaign: null };
            incomingCampaign = null;
            handoff = null;
            redemption = undefined;
          }
        }
        owner = userId;
        preference.owner = userId;
        if (userId) {
          preference.granted = server.granted === true;
          preference.campaign = campaignId(server.campaign);
          // Server-owned consent must not renew itself on every pageview.
          if (!preference.at) preference.at = Date.now();
          if (preference.granted && !preference.id) preference.id = crypto.randomUUID();
          if (!preference.granted && previous !== null) preference.id = "";
        }
        await importHandoff();
        if (revision !== generation) return;
        ready = true;
        persist();
        if (userId && preference.granted && previous === null)
          capture(
            "$identify",
            { anonymous_id: preference.id },
            `identify:${userId}:${preference.id}`,
          );
        promptOpen = !preference.at;
        message = "";
        render();
      } catch {
        ready = false;
      }
    },
  };
  win.__sextantGrowth = { key: JSON.stringify(config), controller };
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    redemption = undefined;
    ++generation;
    prepared.clear();
    ready = false;
    last = "";
    try {
      const saved = JSON.parse(event.newValue ?? "null");
      preference = {
        granted: saved?.granted === true,
        id: anonymousId(saved?.id) ?? "",
        at: Number(saved?.at) || 0,
        owner: typeof saved?.owner === "string" ? saved.owner : null,
        campaign: campaignId(saved?.campaign),
      };
      owner = preference.owner;
    } catch {
      preference.granted = false;
    }
    if (config.surface === "content") {
      ready = true;
      render();
      pageview();
      prepareEntries();
    } else
      void request("/api/analytics/preferences")
        .then((value) => controller.account(value.userId))
        .catch(() => {});
  });
  const templateClick = (event: MouseEvent) => {
    if (event.type === "auxclick" ? event.button !== 1 : event.button !== 0) return;
    const link =
      event.target instanceof Element
        ? event.target.closest<HTMLAnchorElement>("a[data-template-action]")
        : null;
    const action = link?.dataset.templateAction;
    if (!link || (action !== "source" && action !== "setup")) return;
    // Observe authored links without delaying navigation or changing modified clicks.
    capture(action === "source" ? "template.source_opened" : "template.setup_opened", {
      path: currentPath,
    });
  };
  document.addEventListener("click", templateClick, { capture: true });
  document.addEventListener("auxclick", templateClick, { capture: true });
  document.addEventListener("click", (event) => {
    const link =
      event.target instanceof Element
        ? event.target.closest<HTMLAnchorElement>("a[data-product-entry]")
        : null;
    if (
      !link ||
      !ready ||
      !preference.granted ||
      Date.now() - preference.at >= CONSENT_AGE_MS ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    )
      return;
    const campaign = campaignId(link.dataset.productEntry);
    if (!campaign) return;
    const target = new URL(link.href);
    preference.campaign = campaign;
    persist();
    capture("product.entered");
    if (!config.handoffOrigin || target.origin !== config.handoffOrigin) return;
    event.preventDefault();
    const revision = generation;
    void withinClickBudget(prepared.get(preference.id, campaign))
      .then((token) => {
        if (revision === generation && preference.granted && token) target.hash = `growth=${token}`;
      })
      .finally(() => location.assign(target.href));
  });
  render();
  if (document.body) document.body.appendChild(panel);
  else
    document.addEventListener("DOMContentLoaded", () => document.body.appendChild(panel), {
      once: true,
    });
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", prepareEntries, { once: true });
  else prepareEntries();
  return controller;
}
