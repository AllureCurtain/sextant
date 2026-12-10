import { capabilities } from "./capabilities";
import { capabilityKeys, pageCapability, type Capability } from "./capability-schema";
export type BuiltinAppSection = "dashboard" | "playground" | "settings" | "admin";
export type BusinessSection = `business:${string}`;
export type AppSection = BuiltinAppSection | BusinessSection;
export type SupportedSiteLocale = "en" | "es" | "fr";
export type NavigationItem<Key extends string> =
  | {
      key: Key;
      label: string;
      to?: never;
      requires?: Capability;
      audience?: "authenticated" | "admin";
    }
  | {
      key: BusinessSection;
      label: string;
      to: string;
      requires?: Capability;
      audience?: "authenticated" | "admin";
    };
export type SiteLink = { label: string; to: string };
export type AccountSection = "dashboard" | "profile" | "billing";
export type SocialLink = { label: string; url: string };

/** Public build-time values only. Never put credentials or provider keys here. */
export interface SiteConfig {
  homepage?: "template" | "product";
  brand: { name: string; tagline: string; logoLight?: string | null; logoDark?: string | null };
  appearance?: { defaultTheme: "light" | "dark" | "system" };
  /**
   * Optional multi-language UI & blog configuration.
   * Edit `locales` to restrict visible languages (e.g. `["en", "es"]`) or
   * change `defaultLocale` when shipping a single-region product.
   */
  i18n?: {
    defaultLocale?: SupportedSiteLocale;
    locales?: SupportedSiteLocale[];
  };
  seo: {
    /** Explicit public retrieval policy; omit or disable to retain edge robots choices. */
    allowAiRetrieval?: boolean;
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
  social: SocialLink[];
  blog?: { pageSize?: number; enabled?: boolean };
  /** Public content hub copy; independent of the SaaS Markdown blog. */
  content?: {
    title: string;
    description: string;
    metaTitle?: string;
    origin?: string | null;
    featuredId?: string;
  };
  navigation: {
    public: SiteLink[];
    footer: SiteLink[];
    app: NavigationItem<BuiltinAppSection>[];
    account: NavigationItem<AccountSection>[];
    /** Use "$saas" for the deployment's PUBLIC_SAAS_SITE_URL. */
    content: SiteLink[];
    contentFooter: SiteLink[];
  };
  widgets: {
    themeToggle: boolean;
    localeSwitcher?: boolean;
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

function httpsUrl(value: string, field: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || /[\s\\]/.test(value))
    throw new Error(`Invalid site configuration: ${field} must use HTTPS`);
}

/** Public contact destinations shared by both footers and the SaaS contact page. */
export function publicContactLinks(config: SiteConfig): SocialLink[] {
  return [
    ...(config.contact.github ? [{ label: "GitHub", url: config.contact.github }] : []),
    ...(config.contact.discord ? [{ label: "Discord", url: config.contact.discord }] : []),
    ...config.social,
    ...(config.contact.email ? [{ label: "Email", url: `mailto:${config.contact.email}` }] : []),
  ];
}

const VALID_SITE_LOCALES: readonly SupportedSiteLocale[] = ["en", "es", "fr"];

/** Fail early during builds instead of shipping broken links or email headers. */
export function defineSiteConfig(config: SiteConfig): SiteConfig {
  if (config.homepage && !["template", "product"].includes(config.homepage))
    throw new Error("Invalid homepage mode");
  if (
    config.widgets.localeSwitcher !== undefined &&
    typeof config.widgets.localeSwitcher !== "boolean"
  )
    throw new Error("Invalid site configuration: widgets.localeSwitcher");
  if (config.i18n !== undefined) {
    const { defaultLocale, locales } = config.i18n;
    if (defaultLocale !== undefined && !VALID_SITE_LOCALES.includes(defaultLocale)) {
      throw new Error("Invalid site configuration: i18n.defaultLocale");
    }
    if (locales !== undefined) {
      if (
        !Array.isArray(locales) ||
        locales.length === 0 ||
        new Set(locales).size !== locales.length ||
        locales.some((loc) => !VALID_SITE_LOCALES.includes(loc))
      ) {
        throw new Error("Invalid site configuration: i18n.locales");
      }
      if (defaultLocale !== undefined && !locales.includes(defaultLocale)) {
        throw new Error("Invalid site configuration: i18n.defaultLocale must be in i18n.locales");
      }
    }
  }
  if (
    config.blog?.pageSize !== undefined &&
    (!Number.isInteger(config.blog.pageSize) ||
      config.blog.pageSize < 1 ||
      config.blog.pageSize > 50)
  )
    throw new Error("Invalid site configuration: blog.pageSize must be 1–50");

  if (config.blog?.enabled !== undefined && typeof config.blog.enabled !== "boolean")
    throw new Error("Invalid site configuration: blog.enabled");
  if (config.content) {
    text(config.content.title, "content.title", 120);
    text(config.content.description, "content.description", 300);
    if (config.content.metaTitle) text(config.content.metaTitle, "content.metaTitle", 160);
    if (config.content.origin !== undefined && config.content.origin !== null) {
      let origin: URL;
      try {
        origin = new URL(config.content.origin);
      } catch {
        throw new Error("Invalid site configuration: content.origin must be an HTTPS origin");
      }
      if (
        origin.protocol !== "https:" ||
        origin.username ||
        origin.password ||
        origin.pathname !== "/" ||
        origin.search ||
        origin.hash
      )
        throw new Error("Invalid site configuration: content.origin must be an HTTPS origin");
    }
    if (config.content.featuredId && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(config.content.featuredId))
      throw new Error("Invalid site configuration: content.featuredId");
  }
  text(config.brand.name, "brand.name", 80);
  text(config.brand.tagline, "brand.tagline", 160);
  for (const key of ["logoLight", "logoDark"] as const) {
    const path = config.brand[key];
    if (path != null) localPath(path, `brand.${key}`);
  }
  if (config.appearance && !["light", "dark", "system"].includes(config.appearance.defaultTheme))
    throw new Error("Invalid site configuration: appearance.defaultTheme");
  if (config.seo.allowAiRetrieval !== undefined && typeof config.seo.allowAiRetrieval !== "boolean")
    throw new Error("Invalid site configuration: seo.allowAiRetrieval");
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
    httpsUrl(value, `contact.${key}`);
  }
  for (const link of config.social) {
    text(link.label, "social.label", 60);
    httpsUrl(link.url, "social.url");
  }
  const publicLinks = publicContactLinks(config);
  if (
    new Set(publicLinks.map((link) => link.url)).size !== publicLinks.length ||
    new Set(publicLinks.map((link) => link.label.toLowerCase())).size !== publicLinks.length
  )
    throw new Error("Invalid site configuration: duplicate social destination or label");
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
      (!["dashboard", "playground", "settings", "admin"].includes(item.key) &&
        !validBusiness(item)) ||
      sections.has(item.key)
    )
      throw new Error("Invalid site configuration: duplicate or unknown app section");
    sections.add(item.key);
  }
  const accountSections = new Set<string>();
  for (const item of config.navigation.account) {
    text(item.label, "navigation.account.label", 60);
    if (
      (!["dashboard", "profile", "billing"].includes(item.key) && !validBusiness(item)) ||
      accountSections.has(item.key)
    )
      throw new Error("Invalid site configuration: duplicate or unknown account section");
    accountSections.add(item.key);
  }
  for (const item of [...config.navigation.app, ...config.navigation.account]) {
    if (item.requires && !capabilityKeys.includes(item.requires))
      throw new Error("Unknown navigation capability");
    if (item.audience && !["authenticated", "admin"].includes(item.audience))
      throw new Error("Unknown navigation audience");
    if (!item.key.startsWith("business:") && item.to !== undefined)
      throw new Error("Built-in navigation destinations cannot be overridden");
  }
  return config;
}

/** Hiding the blog also removes configured links; its routes enforce the same choice. */
export function visibleSiteLinks(links: SiteLink[], config: SiteConfig): SiteLink[] {
  return links.filter((link) => {
    const module = pageCapability(link.to);
    return (
      (!module || capabilities[module]) &&
      (config.blog?.enabled !== false || !/^\/blog(?:[/?#]|$)/.test(link.to))
    );
  });
}
function validBusiness(item: { key: string; to?: string }) {
  if (!/^business:[a-z][a-z0-9-]{0,49}$/.test(item.key) || !item.to) return false;
  localPath(item.to, "business navigation");
  return true;
}
export function navigationVisible(item: NavigationItem<string>, isAdmin = false): boolean {
  if (
    (item.audience === "admin" ||
      item.key === "admin" ||
      (item.to && /^\/admin(?:[/?#]|$)/.test(item.to))) &&
    !isAdmin
  )
    return false;
  const module =
    item.requires ??
    (item.key === "playground"
      ? "ai"
      : item.key === "billing"
        ? "billing"
        : item.to
          ? pageCapability(item.to)
          : null);
  return !module || capabilities[module];
}
