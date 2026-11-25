import { useEffect } from "react";
import { chatEnabled, installCrisp } from "#/lib/crisp";

declare global {
  interface Window {
    $crisp?: unknown[];
    CRISP_WEBSITE_ID?: string;
  }
}

/** Optional production widget; configuration and script failures leave navigation usable. */
export function CrispChat() {
  useEffect(() => {
    if (!chatEnabled(import.meta.env.PROD, import.meta.env.VITE_CHAT_IN_DEVELOPMENT)) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/config", { signal: controller.signal });
        if (!response.ok) return;
        const config = (await response.json()) as { crisp?: unknown };
        if (!controller.signal.aborted && typeof config.crisp === "string")
          installCrisp(config.crisp, window, document);
      } catch {
        // Chat is optional, including blocked configuration or embed requests.
      }
    }
    void load();
    // An installed widget belongs to the document; remounts neither hide nor duplicate it.
    return () => controller.abort();
  }, []);
  return null;
}
