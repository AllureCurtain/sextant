import { siteConfig } from "@sextant/site-config";
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { en } from "../locales/en";
import { es } from "../locales/es";
import { fr } from "../locales/fr";

/**
 * Multi-locale dictionary and cookie-backed locale resolution (`en`, `es`, `fr`).
 *
 * Configure active locales and default locale in `packages/site-config/src/site.ts`
 * (`siteConfig.i18n`). Defaults strictly to `"en"` when no explicit `sextant_locale`
 * cookie has been chosen by the visitor so first-paint SSR, canonical SEO metadata,
 * and automated English browser suites stay deterministic.
 */

export const SUPPORTED_LOCALES = ["en", "es", "fr"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "sextant_locale";

export const LOCALE_LABELS: Record<Locale, { code: string; label: string }> = {
  en: { code: "EN", label: "English" },
  es: { code: "ES", label: "Espanol" },
  fr: { code: "FR", label: "Francais" },
};

export type Messages = typeof en;

const DICTIONARIES: Record<Locale, Messages> = {
  en,
  es,
  fr,
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

/** Active locales configured in `siteConfig.i18n.locales` (falls back to all supported). */
export function getActiveLocales(): readonly Locale[] {
  const configured = siteConfig.i18n?.locales;
  return configured && configured.length > 0 ? configured : SUPPORTED_LOCALES;
}

/** Default locale configured in `siteConfig.i18n.defaultLocale` (falls back to `"en"`). */
export function getDefaultLocale(): Locale {
  const configured = siteConfig.i18n?.defaultLocale;
  return configured && isLocale(configured) ? configured : DEFAULT_LOCALE;
}

export function isEnabledLocale(value: unknown): value is Locale {
  return isLocale(value) && (getActiveLocales() as readonly string[]).includes(value);
}

export function parseLocaleCookie(cookieHeader: string | null | undefined): Locale | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [rawName, ...rest] = part.trim().split("=");
    if (rawName === LOCALE_COOKIE) {
      let candidate = rest.join("=").trim();
      try {
        candidate = decodeURIComponent(candidate);
      } catch {
        return null;
      }
      if (isEnabledLocale(candidate)) return candidate;
    }
  }
  return null;
}

/**
 * Resolve locale for SSR loaders from an explicit `sextant_locale` cookie,
 * falling back to `getDefaultLocale()`.
 */
export function getLocaleFromRequest(request: Request): Locale {
  return parseLocaleCookie(request.headers.get("cookie")) ?? getDefaultLocale();
}

/** Client-side document locale resolver. */
export function getLocaleFromDocument(): Locale {
  if (typeof document === "undefined") return getDefaultLocale();
  const fromCookie = parseLocaleCookie(document.cookie);
  if (fromCookie) return fromCookie;
  const htmlLang = document.documentElement.lang;
  return isEnabledLocale(htmlLang) ? htmlLang : getDefaultLocale();
}

export function persistLocaleChoice(next: Locale) {
  if (typeof document === "undefined") return;
  const secure =
    typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${LOCALE_COOKIE}=${encodeURIComponent(next)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  document.documentElement.lang = next;
}

type DotPaths<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : DotPaths<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type MessageKey = DotPaths<Messages>;

function lookup(dict: Messages, key: string): string | undefined {
  let node: unknown = dict;
  for (const part of key.split(".")) {
    if (node === null || typeof node !== "object") return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === "string" ? node : undefined;
}

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (full, token: string) =>
    Object.hasOwn(vars, token) ? String(vars[token]) : full,
  );
}

export type TranslateFn = (key: MessageKey, vars?: Record<string, string | number>) => string;

export function translator(locale: Locale = DEFAULT_LOCALE): TranslateFn {
  const active = DICTIONARIES[locale] ?? en;
  return (key, vars) => interpolate(lookup(active, key) ?? lookup(en, key) ?? key, vars);
}

const PUBLIC_LINK_KEYS: Record<string, MessageKey> = {
  "/docs": "nav.docs",
  "/pricing": "nav.pricing",
  "/blog": "nav.blog",
  "/showcase": "nav.showcase",
  "/tools": "nav.tools",
  "/changelog": "nav.changelog",
  "/roadmap": "nav.roadmap",
  "/waitlist": "nav.waitlist",
  "/commits": "nav.commits",
  "/contact": "nav.contact",
  "/about": "nav.about",
  "/privacy": "nav.privacy",
  "/terms": "nav.terms",
  "/cookies": "nav.cookies",
};

/**
 * Translates built-in public/footer link labels when a non-English locale is active,
 * while preserving exact `siteConfig` labels in English (including custom labels).
 */
export function translateSiteLinkLabel(
  to: string,
  fallbackLabel: string,
  locale: Locale,
  t: TranslateFn,
  isTemplatePricing = false,
): string {
  if (isTemplatePricing) {
    return locale === "en" ? "Demo pricing" : t("nav.demoPricing");
  }
  if (locale === "en") return fallbackLabel;
  if (to === "/tools" && fallbackLabel.toLowerCase().includes("free")) {
    return t("nav.freeTools");
  }
  const key = PUBLIC_LINK_KEYS[to];
  return key ? t(key) : fallbackLabel;
}

const APP_SECTION_KEYS: Record<string, MessageKey> = {
  dashboard: "appShell.dashboard",
  playground: "appShell.playground",
  settings: "appShell.settings",
  admin: "appShell.admin",
  profile: "appShell.profile",
  billing: "appShell.billing",
};

export function translateAppSectionLabel(
  sectionKey: string,
  fallbackLabel: string,
  locale: Locale,
  t: TranslateFn,
): string {
  if (locale === "en") return fallbackLabel;
  if (sectionKey === "playground" && fallbackLabel.toLowerCase().includes("workspace")) {
    return t("appShell.aiWorkspace");
  }
  const key = APP_SECTION_KEYS[sectionKey];
  return key ? t(key) : fallbackLabel;
}

// ── React plumbing ─────────────────────────────────────────────────────────

const LocaleContext = createContext<{
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: TranslateFn;
}>({
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  t: translator(),
});

export function LocaleProvider({
  locale = getDefaultLocale(),
  children,
}: {
  locale?: Locale;
  children: ReactNode;
}) {
  const [activeLocale, setActiveLocale] = useState<Locale>(locale);

  useEffect(() => {
    setActiveLocale(locale);
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    if (!isEnabledLocale(next)) return;
    setActiveLocale(next);
    persistLocaleChoice(next);
  }, []);

  const value = useMemo(
    () => ({
      locale: activeLocale,
      setLocale,
      t: translator(activeLocale),
    }),
    [activeLocale, setLocale],
  );

  return createElement(LocaleContext.Provider, { value }, children);
}

export function useLocale(): Locale {
  return useContext(LocaleContext).locale;
}

export function useSetLocale(): (next: Locale) => void {
  return useContext(LocaleContext).setLocale;
}

export function useT(): TranslateFn {
  return useContext(LocaleContext).t;
}
