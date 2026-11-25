import { siteConfig, type SiteConfig } from "@sextant/site-config";

export const THEME_STORAGE_KEY = "sextant-theme";
export type Theme = "light" | "dark";

/** Uses only validated enum/boolean constants in the inline pre-hydration script. */
export function themeBootstrap(config: SiteConfig = siteConfig) {
  const mode = config.appearance?.defaultTheme ?? "system";
  if (!["light", "dark", "system"].includes(mode)) throw new Error("Invalid default theme");
  return `(function(){var t=${JSON.stringify(mode)};${
    config.widgets.themeToggle
      ? `try{var p=localStorage.getItem("${THEME_STORAGE_KEY}");if(p==="light"||p==="dark")t=p;}catch(e){}`
      : ""
  }if(t==="system"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}document.documentElement.classList.toggle("dark",t==="dark");})();`;
}
