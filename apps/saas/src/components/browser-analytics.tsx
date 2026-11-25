import { browserAnalyticsConfig, startBrowserAnalytics } from "@sextant/analytics";
import { useLocation } from "@tanstack/react-router";
import { useEffect } from "react";

const config = browserAnalyticsConfig(import.meta.env, "VITE", {
  production: import.meta.env.PROD,
});

export function BrowserAnalytics() {
  const pathname = useLocation({ select: (location) => location.pathname });
  useEffect(() => {
    startBrowserAnalytics(config).pageview(`${window.location.origin}${pathname}`);
  }, [pathname]);
  return null;
}
