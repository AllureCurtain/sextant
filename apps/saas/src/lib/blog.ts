import { marked } from "marked";
import { siteConfig } from "@sextant/site-config";
import { parseBlogSources, blogPage, type BlogSource } from "./blog-content";
import { getActiveLocales, SUPPORTED_LOCALES, type Locale } from "./i18n";

export type BlogPost = BlogSource & { html: string };
const files = import.meta.glob("../content/blog/*.md", {
  eager: true,
  query: "?raw",
  import: "default",
}) as Record<string, string>;

const postsByLocale: Record<Locale, BlogPost[]> = Object.fromEntries(
  SUPPORTED_LOCALES.map((loc) => [
    loc,
    parseBlogSources(files, loc).map(({ content, ...data }) => ({
      ...data,
      content,
      html: marked.parse(content, { async: false }),
    })),
  ]),
) as Record<Locale, BlogPost[]>;

export function listPosts(locale: Locale = "en"): BlogPost[] {
  return postsByLocale[locale] ?? postsByLocale.en;
}
export function getPost(slug: string, locale: Locale = "en"): BlogPost | undefined {
  return listPosts(locale).find((post) => post.slug === slug);
}

/**
 * Returns every active locale that has a native (non-fallback) translation for `slug`.
 */
export function getAvailablePostLocales(slug: string): Locale[] {
  return getActiveLocales().filter((loc) => {
    const candidate = postsByLocale[loc]?.find((post) => post.slug === slug);
    return candidate?.locale === loc;
  });
}

export function getBlogPage(page: number, locale: Locale = "en") {
  return blogPage(listPosts(locale), page, siteConfig.blog?.pageSize ?? 6);
}
export function formatPostDate(iso: string, locale: Locale = "en"): string {
  const bcp47 = locale === "es" ? "es-ES" : locale === "fr" ? "fr-FR" : "en-US";
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(bcp47, {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
