import { chatVisible, type ChatConfig } from "./chat-config";
import { installCrisp } from "./crisp";

type Chatwoot = {
  hasLoaded: boolean;
  reset(): void;
  toggle(state: "open" | "close"): void;
  toggleBubbleVisibility(state: "show" | "hide"): void;
};
declare global {
  interface Window {
    $crisp?: unknown[];
    CRISP_WEBSITE_ID?: string;
    chatwootSDK?: { run(options: { baseUrl: string; websiteToken: string }): void };
    chatwootSettings?: Record<string, unknown>;
    $chatwoot?: Chatwoot;
  }
}
export const chatResetKey = "sextant:chat-reset";
export const chatResetEvent = "sextant:chat-reset";
/** Shared by auth mutations and other tabs. Contains no account or conversation data. */
export function announceChatReset() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(chatResetEvent));
  try {
    localStorage.setItem(chatResetKey, crypto.randomUUID());
  } catch {
    /* Storage can be blocked. */
  }
}
export interface ChatController {
  update(path: string, settled: boolean): void;
  reset(): void;
}
let singleton: { key: string; controller: ChatController } | undefined;

/** One provider owns this document. Provider changes require a reload. */
export function startChat(config: ChatConfig): ChatController | null {
  if (config.provider === "none") return null;
  const key = JSON.stringify(config);
  if (singleton) return singleton.key === key ? singleton.controller : null;
  let path = "/",
    settled = false,
    ready = false,
    resetPending = true,
    loading = false;
  let generation = 0;
  let crispInitialized = false;
  let crispSession: string | undefined;
  const guard = document.createElement("style");
  guard.dataset.sextantChatGuard = "true";
  document.head.appendChild(guard);
  function visibility() {
    const visible = ready && settled && chatVisible(config, path);
    // Hide immediately, including the interval while the provider is resetting.
    guard.textContent = visible
      ? ""
      : ".woot-widget-holder,.woot--bubble-holder,.crisp-client{display:none!important;visibility:hidden!important;pointer-events:none!important}";
    try {
      if (config.provider === "chatwoot") {
        window.$chatwoot?.toggleBubbleVisibility(visible ? "show" : "hide");
        if (!visible) window.$chatwoot?.toggle("close");
      } else {
        window.$crisp?.push(["do", visible ? "chat:show" : "chat:hide"]);
        if (!visible) window.$crisp?.push(["do", "chat:close"]);
      }
    } catch {
      /* Optional provider must not break navigation. */
    }
  }
  function reset() {
    ready = false;
    resetPending = true;
    generation++;
    visibility();
    if (config.provider === "chatwoot" && window.$chatwoot) {
      const current = generation;
      try {
        window.$chatwoot.hasLoaded = false;
        window.$chatwoot.reset();
        resetPending = false;
        // The SDK sets hasLoaded after its new frame has initialized, but does
        // not emit chatwoot:ready again after reset (verified upstream behavior).
        let attempts = 0;
        const check = () => {
          if (current !== generation) return;
          if (window.$chatwoot?.hasLoaded) {
            ready = true;
            visibility();
            return;
          }
          if (++attempts < 100) window.setTimeout(check, 100);
        };
        check();
      } catch {
        /* Remain hidden if reset cannot be verified. */
      }
    } else if (config.provider === "crisp" && window.$crisp && crispInitialized) {
      window.$crisp.push(["do", "session:reset"]);
      resetPending = false;
    }
  }
  function install() {
    if (loading || config.provider === "none") return;
    loading = true;
    visibility();
    if (config.provider === "crisp") {
      window.$crisp ??= [];
      window.$crisp.push(["config", "position:reverse", [config.position === "left"]]);
      window.$crisp.push([
        "on",
        "session:loaded",
        (id: string) => {
          if (!crispInitialized || resetPending) {
            crispInitialized = true;
            crispSession = id;
            reset();
          } else if (id !== crispSession) {
            crispSession = id;
            ready = true;
            visibility();
          }
        },
      ]);
      // First loaded session stays hidden until a reset yields a different session.
      installCrisp(config.websiteId, window, document);
      return;
    }
    window.chatwootSettings = {
      position: config.position,
      hideMessageBubble: true,
      showUnreadMessagesDialog: false,
      showPopoutButton: false,
    };
    const onReady = () => {
      if (resetPending) reset();
      else {
        ready = true;
        visibility();
      }
    };
    window.addEventListener("chatwoot:ready", onReady);
    const script = document.createElement("script");
    script.src = `${config.baseUrl.replace(/\/$/, "")}/packs/js/sdk.js`;
    script.async = true;
    script.dataset.sextantChat = "chatwoot";
    script.onload = () => {
      try {
        window.chatwootSDK?.run({
          baseUrl: config.baseUrl.replace(/\/$/, ""),
          websiteToken: config.websiteToken,
        });
      } catch {
        /* Remain hidden if initialization fails. */
      }
    };
    script.onerror = () => {
      script.remove(); /* No automatic retry or repeated provider requests. */
    };
    document.head.appendChild(script);
  }
  const controller = {
    update(nextPath: string, nextSettled: boolean) {
      path = nextPath;
      settled = nextSettled;
      if (settled && chatVisible(config, path)) install();
      visibility();
    },
    reset,
  };
  singleton = { key, controller };
  return controller;
}
