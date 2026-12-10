import { expect, test } from "vitest";
import {
  DEFAULT_LOCALE,
  getActiveLocales,
  getLocaleFromRequest,
  isLocale,
  parseLocaleCookie,
  SUPPORTED_LOCALES,
  translateAppSectionLabel,
  translateSiteLinkLabel,
  translator,
} from "./i18n";

test("locale resolver defaults to English and honors explicit sextant_locale cookie", () => {
  expect(DEFAULT_LOCALE).toBe("en");
  expect(SUPPORTED_LOCALES).toEqual(["en", "es", "fr"]);
  expect(getActiveLocales()).toEqual(["en", "es", "fr"]);
  expect(isLocale("es")).toBe(true);
  expect(isLocale("de")).toBe(false);
  expect(parseLocaleCookie("theme=dark; sextant_locale=fr")).toBe("fr");
  expect(parseLocaleCookie("sextant_locale=unknown")).toBeNull();
  expect(parseLocaleCookie("sextant_locale=%E0%A4%A")).toBeNull();

  const plainReq = new Request("https://app.example.test/", {
    headers: { "accept-language": "fr-FR,fr;q=0.9" },
  });
  expect(getLocaleFromRequest(plainReq)).toBe("en");

  const cookieReq = new Request("https://app.example.test/", {
    headers: { cookie: "sextant_locale=es" },
  });
  expect(getLocaleFromRequest(cookieReq)).toBe("es");
});

test("dictionaries translate canonical keys, interpolate tokens, and localize nav helpers", () => {
  const tEn = translator("en");
  const tEs = translator("es");
  const tFr = translator("fr");

  expect(tEn("nav.pricing")).toBe("Pricing");
  expect(tEs("nav.pricing")).toBe("Precios");
  expect(tFr("nav.pricing")).toBe("Tarifs");
  expect(tEs("home.hero.titleA")).toBe("Construye tu SaaS.");
  expect(tFr("home.hero.titleA")).toBe("Construisez votre SaaS.");

  expect(tEs("productHome.openWorkspace", { brand: "Northstar" })).toBe(
    "Abre hoy tu espacio en Northstar",
  );
  expect(tFr("pricing.subtitleCredits", { credits: 25 })).toContain("25 credits");

  expect(translateSiteLinkLabel("/docs", "Docs", "en", tEn)).toBe("Docs");
  expect(translateSiteLinkLabel("/docs", "Docs", "es", tEs)).toBe("Documentacion");
  expect(translateAppSectionLabel("playground", "AI workspace", "fr", tFr)).toBe("Espace IA");
});
