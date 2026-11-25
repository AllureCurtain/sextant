export type AppSection = "dashboard" | "playground" | "settings" | "admin";
export type SiteLink = { label: string; to: string };

/** Public build-time values only. Never put credentials or provider keys here. */
export interface SiteConfig {
  brand: { name: string; tagline: string };
  seo: {
    saasDescription: string;
    contentDescription: string;
    saasImage: string | null;
    contentImage: string | null;
    saasIcon: string | null;
    contentIcon: string | null;
  };
  contact: {
    email: string | null;
    securityEmail: string | null;
    github: string | null;
    discord: string | null;
  };
  navigation: {
    public: SiteLink[];
    footer: SiteLink[];
    app: { key: AppSection; label: string }[];
    /** Use "$saas" for the deployment's PUBLIC_SAAS_SITE_URL. */
    content: SiteLink[];
    contentFooter: SiteLink[];
  };
  widgets: {
    themeToggle: boolean;
    notifications: boolean;
    newsletter: boolean;
    waitlist: boolean;
    chat: boolean;
    contentAnalytics: boolean;
  };
}

function text(value: string, field: string, max: number) {
  if (!value.trim() || value.length > max || /[\r\n]/.test(value) || value.includes("\u0000"))
    throw new Error(`Invalid site configuration: ${field}`);
}

function localPath(value: string, field: string) {
  if (!/^\/(?!\/)/.test(value) || /[\\\s]/.test(value) || value.includes("\u0000"))
    throw new Error(`Invalid site configuration: ${field} must be a local path`);
}

/** Fail early during builds instead of shipping broken links or email headers. */
export function defineSiteConfig(config: SiteConfig): SiteConfig {
  text(config.brand.name, "brand.name", 80);
  text(config.brand.tagline, "brand.tagline", 160);
  text(config.seo.saasDescription, "seo.saasDescription", 500);
  text(config.seo.contentDescription, "seo.contentDescription", 500);
  for (const key of ["saasImage", "contentImage", "saasIcon", "contentIcon"] as const) {
    const path = config.seo[key];
    if (path !== null) localPath(path, `seo.${key}`);
  }
  for (const key of ["email", "securityEmail"] as const) {
    const address = config.contact[key];
    if (address !== null && !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(address))
      throw new Error(`Invalid site configuration: contact.${key}`);
  }
  for (const key of ["github", "discord"] as const) {
    const value = config.contact[key];
    if (value === null) continue;
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || /[\s\\]/.test(value))
      throw new Error(`Invalid site configuration: contact.${key} must use HTTPS`);
  }
  for (const key of ["public", "footer", "content", "contentFooter"] as const) {
    const destinations = new Set<string>();
    for (const link of config.navigation[key]) {
      text(link.label, `navigation.${key}.label`, 60);
      if (!(key === "content" && link.to === "$saas")) localPath(link.to, `navigation.${key}.to`);
      if (destinations.has(link.to))
        throw new Error(`Invalid site configuration: duplicate ${key} destination`);
      destinations.add(link.to);
    }
  }
  const sections = new Set<AppSection>();
  for (const item of config.navigation.app) {
    text(item.label, "navigation.app.label", 60);
    if (
      !["dashboard", "playground", "settings", "admin"].includes(item.key) ||
      sections.has(item.key)
    )
      throw new Error("Invalid site configuration: duplicate or unknown app section");
    sections.add(item.key);
  }
  return config;
}
