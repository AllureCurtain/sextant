import { authClient } from "#/lib/auth-client";
import { browserAnalyticsConfig, startBrowserAnalytics } from "@sextant/analytics";
import { useLocation } from "@tanstack/react-router";
import { useEffect } from "react";

const config = browserAnalyticsConfig(import.meta.env, "VITE", {
  production: import.meta.env.PROD,
});

export function BrowserAnalytics() {
  const session = authClient.useSession();
  const owner = session.data?.user.id ?? null;
  const pending = session.isPending;
  const pathname = useLocation({ select: (location) => location.pathname });
  useEffect(() => {
    const controller = startBrowserAnalytics(config);
    if (config.provider === "posthog") {
      if (pending) return;
      let active = true;
      void controller.account?.(owner).then(() => {
        if (active) controller.pageview(`${window.location.origin}${pathname}`);
      });
      return () => {
        active = false;
      };
    }
    controller.pageview(`${window.location.origin}${pathname}`);
  }, [pathname, owner, pending]);
  return null;
}
